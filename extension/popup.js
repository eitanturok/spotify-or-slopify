import { SECONDS } from "./config.js";

const button = document.querySelector("button");
const title = document.querySelector("#title");
const score = document.querySelector("#score");
const verdict = document.querySelector("#verdict");

const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const onSpotify = tab.url?.startsWith("https://open.spotify.com");

button.onclick = async () => {
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  chrome.runtime.sendMessage({ type: "start", streamId, title: tab.title });
};

function render(check) {
  button.disabled = !onSpotify || ["listening", "analyzing"].includes(check?.status);
  if (!onSpotify) return (verdict.textContent = "Open open.spotify.com to check a song.");
  if (!check) return;

  title.textContent = check.title;
  score.textContent = "";
  score.className = "";

  if (check.status === "listening") verdict.textContent = `Listening for ${SECONDS} seconds…`;
  if (check.status === "analyzing") verdict.textContent = "Analyzing…";
  if (check.status === "error") verdict.textContent = check.error;
  if (check.status === "done") {
    const isAI = check.ai_probability > 0.5;
    score.textContent = `${Math.round(check.ai_probability * 100)}%`;
    score.className = isAI ? "ai" : "human";
    verdict.textContent = isAI ? "Likely AI-generated" : "Likely human-made";
  }
}

render((await chrome.storage.local.get("check")).check);
chrome.storage.onChanged.addListener((changes) => render(changes.check?.newValue));
