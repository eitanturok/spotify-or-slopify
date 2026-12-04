// lofcz "fakeprint" detector: AI vocoders leave faint peaks in the 1-8 kHz spectrum.
// Average the spectrum, subtract its lower hull, and score the leftover peaks with logistic regression (weights.js).
const N = 8192, HOP = 4096, LO = 512, HI = 4097; // 16 kHz audio, so bins 512..4096 are 1-8 kHz
const HANN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / N));
const SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / N));
const REVERSE = Uint32Array.from({ length: N }, (_, i) => parseInt(i.toString(2).padStart(13, "0").split("").reverse().join(""), 2));

function fft(re, im) {
  for (let size = 2; size <= N; size *= 2) {
    const half = size / 2, step = N / size;
    for (let start = 0; start < N; start += size) {
      for (let j = 0; j < half; j++) {
        const a = start + j, b = a + half, c = COS[j * step], s = SIN[j * step];
        const tr = re[b] * c - im[b] * s, ti = re[b] * s + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  }
}

// audio: mono Float32Array at 16 kHz, any length. Returns the probability that it's AI.
function aiProbability(audio) {
  const reflect = (i) => (i < 0 ? -i : i >= audio.length ? 2 * audio.length - 2 - i : i);
  const frames = Math.floor(audio.length / HOP) + 1;
  const mean = new Float64Array(HI - LO), re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[REVERSE[i]] = audio[reflect(f * HOP + i - N / 2)] * HANN[i]; im[REVERSE[i]] = 0; }
    fft(re, im);
    for (let k = LO; k < HI; k++) mean[k - LO] += (10 * Math.log10(Math.min(Math.max(re[k] * re[k] + im[k] * im[k], 1e-10), 1e6))) / frames;
  }
  const residue = mean.map((m, i) => {
    let hull = Infinity;
    for (let j = i - 5; j < i + 5; j++) hull = Math.min(hull, mean[Math.min(Math.max(j, 0), mean.length - 1)]);
    return Math.min(Math.max(m - Math.max(hull, -45), 0), 5);
  });
  const max = Math.max(...residue) + 1e-6;
  const logit = residue.reduce((sum, r, i) => sum + (r / max) * WEIGHTS[i], BIAS);
  return 1 / (1 + Math.exp(-logit));
}

// The same detector compiled from tinygrad to WebAssembly (export_lofcz.py, lofcz_tg.js). Falls back to aiProbability above.
const FRAMES = 118, PADDED = HOP * (FRAMES + 1); // fixed input size: previews up to 30.2 s
let tinygrad;
function loadTinygrad() {
  tinygrad ??= lofczWasm().then((wasm) => {
    const weights = Uint8Array.from(atob(LOFCZ_TG_WEIGHTS.data), (c) => c.charCodeAt(0));
    let offset = 0;
    LOFCZ_TG_WEIGHTS.sizes.forEach((size, i) => {
      const ptr = wasm._malloc(size * 4);
      wasm.HEAPU8.set(weights.subarray(offset, offset + size * 4), ptr);
      wasm._set_buf(i, ptr);
      offset += size * 4;
    });
    const output = wasm._malloc(4), audio = wasm._malloc(PADDED * 4), frames = wasm._malloc(4);
    return (clip) => {
      clip = clip.subarray(0, FRAMES * HOP - 1);
      const padded = new Float32Array(PADDED); // reflect-pad by HOP on each side, then zeros
      for (let i = 0; i < Math.min(PADDED, clip.length + 2 * HOP); i++) {
        const j = Math.abs(i - HOP);
        padded[i] = clip[j < clip.length ? j : 2 * clip.length - 2 - j];
      }
      wasm.HEAPU8.set(new Uint8Array(padded.buffer), audio);
      wasm.HEAPU8.set(new Uint8Array(Float32Array.of(Math.floor(clip.length / HOP) + 1).buffer), frames);
      wasm._net(output, audio, frames);
      const logit = new Float32Array(wasm.HEAPU8.slice(output, output + 4).buffer)[0];
      return 1 / (1 + Math.exp(-logit));
    };
  });
  return tinygrad;
}

async function detect(preview) {
  const mp3 = await (await fetch(preview)).arrayBuffer();
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(mp3); // Chrome resamples to 16 kHz
  const audio = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < audio.length; i++) audio[i] += channel[i] / decoded.numberOfChannels;
  }
  try {
    return { probability: (await loadTinygrad())(audio) };
  } catch (error) {
    console.warn("[slopify] tinygrad WebAssembly failed, using plain JavaScript", error);
    return { probability: aiProbability(audio) };
  }
}
