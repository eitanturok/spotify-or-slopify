const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const button = document.querySelector("button");
const score = document.querySelector("b");
const text = document.querySelector("p");

if (!tab.url?.startsWith("https://open.spotify.com")) {
  button.disabled = true;
  text.textContent = "Open open.spotify.com to check a song.";
}

button.onclick = async () => {
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  await chrome.storage.local.set({ check: { title: tab.title } });
  chrome.runtime.sendMessage({ streamId, title: tab.title });
};

function render(check) {
  if (!check || button.disabled) return;
  const percent = Math.round(check.ai_probability * 100);
  score.textContent = isNaN(percent) ? "" : `${percent}% AI`;
  score.className = percent > 50 ? "ai" : "human";
  text.textContent = check.error ?? (isNaN(percent) ? `Listening to ${check.title}…` : check.title);
}

render((await chrome.storage.local.get("check")).check);
chrome.storage.onChanged.addListener((changes) => render(changes.check.newValue));
