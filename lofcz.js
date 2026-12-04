const N = 8192, HOP = 4096, LO = 512, HI = 4097;
const WINDOW = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
const COS = Float64Array.from({ length: N / 2 }, (_, i) => Math.cos((-2 * Math.PI * i) / N));
const SIN = Float64Array.from({ length: N / 2 }, (_, i) => Math.sin((-2 * Math.PI * i) / N));
const REV = Uint32Array.from({ length: N }, (_, i) => parseInt(i.toString(2).padStart(13, "0").split("").reverse().join(""), 2));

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

function lofczLogit(audio, w, b) {
  const reflect = (i) => (i < 0 ? -i : i >= audio.length ? 2 * audio.length - 2 - i : i);
  const frames = Math.floor(audio.length / HOP) + 1;
  const mean = new Float64Array(HI - LO), re = new Float64Array(N), im = new Float64Array(N);
  for (let f = 0; f < frames; f++) {
    for (let i = 0; i < N; i++) { re[REV[i]] = audio[reflect(f * HOP + i - HOP)] * WINDOW[i]; im[REV[i]] = 0; }
    fft(re, im);
    for (let k = LO; k < HI; k++) mean[k - LO] += (10 * Math.log10(Math.min(Math.max(re[k] * re[k] + im[k] * im[k], 1e-10), 1e6))) / frames;
  }
  const residue = mean.map((m, i) => {
    let hull = Infinity;
    for (let j = i - 5; j < i + 5; j++) hull = Math.min(hull, mean[Math.min(Math.max(j, 0), mean.length - 1)]);
    return Math.min(Math.max(m - Math.max(hull, -45), 0), 5);
  });
  const max = Math.max(...residue) + 1e-6;
  return residue.reduce((sum, r, i) => sum + (r / max) * w[i], b);
}

if (typeof module !== "undefined") module.exports = { lofczLogit };
