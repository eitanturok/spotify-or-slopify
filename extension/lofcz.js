// lofcz "fakeprint" detector (github.com/lofcz/ai-music-detector), compiled from tinygrad to WebAssembly by export_lofcz.py
// AI vocoders leave faint peaks in the 1-8 kHz spectrum. The model averages the spectrum, subtracts its lower hull, and scores the peaks
const HOP = 4096, FRAMES = 118, PADDED = HOP * (FRAMES + 1) // fixed input size: previews up to 30.2 s

const model = lofczWasm().then((wasm) => {
  const weights = new Float32Array(Uint8Array.from(atob(LOFCZ_TG_WEIGHTS.data), (c) => c.charCodeAt(0)).buffer)
  let offset = 0
  for (const [i, size] of LOFCZ_TG_WEIGHTS.sizes.entries()) {
    const ptr = wasm._malloc(size * 4)
    wasm.HEAPF32.set(weights.subarray(offset, offset + size), ptr / 4)
    wasm._set_buf(i, ptr)
    offset += size
  }
  const output = wasm._malloc(4), input = wasm._malloc(PADDED * 4), frames = wasm._malloc(4)
  return (audio, count) => {
    wasm.HEAPF32.set(audio, input / 4)
    wasm.HEAPF32[frames / 4] = count
    wasm._net(output, input, frames)
    return wasm.HEAPF32[output / 4]
  }
})

async function aiProbability(preview) {
  const mp3 = await (await fetch(preview)).arrayBuffer()
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(mp3) // Chrome resamples to 16 kHz
  const clip = new Float32Array(Math.min(decoded.length, FRAMES * HOP - 1))
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    const channel = decoded.getChannelData(c)
    for (let i = 0; i < clip.length; i++) clip[i] += channel[i] / decoded.numberOfChannels
  }

  const audio = new Float32Array(PADDED) // reflect-pad by HOP on each side, then zeros
  for (let i = 0; i < Math.min(PADDED, clip.length + 2 * HOP); i++) {
    const j = Math.abs(i - HOP)
    audio[i] = clip[j < clip.length ? j : 2 * clip.length - 2 - j]
  }

  const logit = (await model)(audio, Math.floor(clip.length / HOP) + 1)
  return 1 / (1 + Math.exp(-logit))
}
