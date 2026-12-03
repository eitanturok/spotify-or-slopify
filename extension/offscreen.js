const API_URL = "https://eitanturok--spotify-ai-detector-detector-detect.us-east.modal.run";
const SECONDS = 20;

const { streamId, title } = Object.fromEntries(new URLSearchParams(location.search));

try {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
  });
  const speakers = new AudioContext();
  speakers.createMediaStreamSource(stream).connect(speakers.destination);

  const recorder = new MediaRecorder(stream);
  recorder.start();
  await new Promise((resolve) => setTimeout(resolve, SECONDS * 1000));
  recorder.stop();
  const { data } = await new Promise((resolve) => (recorder.ondataavailable = resolve));
  stream.getTracks().forEach((track) => track.stop());

  const response = await fetch(API_URL, { method: "POST", body: data });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.detail ?? `Server error ${response.status}`);
  chrome.runtime.sendMessage({ title, ...result });
} catch (error) {
  chrome.runtime.sendMessage({ title, error: error.message });
}
