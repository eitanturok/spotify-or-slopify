import * as ort from "./ort.wasm.bundle.min.mjs";

const MODEL = "model.onnx";
const WINDOW = 5 * 16000;

ort.env.wasm.numThreads = 1;
const session = ort.InferenceSession.create(MODEL);

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (message.target !== "offscreen") return;
  detect(message.preview).then(reply, (error) => reply({ error: String(error) }));
  return true;
});

async function detect(preview) {
  const mp3 = await (await fetch(preview)).arrayBuffer();
  const decoded = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(mp3);
  const channels = Array.from({ length: decoded.numberOfChannels }, (_, i) => decoded.getChannelData(i));
  const audio = channels[0].map((_, i) => channels.reduce((sum, channel) => sum + channel[i], 0) / channels.length);

  const count = Math.max(1, Math.floor(audio.length / WINDOW));
  const windows = new Float32Array(count * WINDOW);
  windows.set(audio.subarray(0, count * WINDOW));
  const { probability } = await (await session).run({ audio: new ort.Tensor("float32", windows, [count, WINDOW]) });
  return { probability: probability.data.reduce((sum, p) => sum + p, 0) / count };
}
