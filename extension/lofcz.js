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

async function detect(preview) {
  const mp3 = await (await fetch(preview)).arrayBuffer();
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(mp3); // Chrome resamples to 16 kHz
  const audio = new Float32Array(decoded.length);
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c);
    for (let i = 0; i < audio.length; i++) audio[i] += channel[i] / decoded.numberOfChannels;
  }
  return { probability: aiProbability(audio) };
}
