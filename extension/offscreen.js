import { API_URL, SECONDS } from "./config.js";

const update = (fields) => chrome.runtime.sendMessage({ type: "update", ...fields });

chrome.runtime.onMessage.addListener((message) => {
  if (message.type === "record") check(message.streamId);
});

async function check(streamId) {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
    });

    const speakers = new AudioContext();
    speakers.createMediaStreamSource(stream).connect(speakers.destination);

    const audio = await record(stream, SECONDS * 1000);
    stream.getTracks().forEach((track) => track.stop());
    speakers.close();

    update({ status: "analyzing" });
    const response = await fetch(API_URL, { method: "POST", body: audio });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.detail ?? `Server error ${response.status}`);
    update({ status: "done", ...result });
  } catch (error) {
    update({ status: "error", error: error.message });
  }
}

function record(stream, milliseconds) {
  return new Promise((resolve) => {
    const recorder = new MediaRecorder(stream, { mimeType: "audio/webm" });
    const chunks = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => resolve(new Blob(chunks, { type: "audio/webm" }));
    recorder.start();
    setTimeout(() => recorder.stop(), milliseconds);
  });
}
