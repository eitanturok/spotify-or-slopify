const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
const $ = (id) => document.getElementById(id);

const steps = [
  "Play a song and we'll check it automatically.",
  "Step 1 of 2: Getting Spotify's 30-second preview of the song…",
  "Step 2 of 2: Our AI detector is listening to those 30 seconds…",
];

function show(status) {
  const done = status?.step === 3;
  const result = done ? status.probability ?? null : undefined;
  const { label, color, mouth } = level(result);
  const percent = Math.round(result * 100);

  $("robot").innerHTML = robot(mouth, 72);
  $("robot").style.color = color;
  $("title").textContent = status?.title.replace(" | Spotify", "") ?? "";
  $("verdict").textContent = done ? (isNaN(percent) ? label : `${percent}% AI · ${label}`) : "";
  $("verdict").style.color = color;
  $("fill").style.width = `${((status?.step ?? 0) / 3) * 100}%`;
  $("fill").className = status && !done ? "busy" : "";
  $("message").textContent = done ? status.error ?? "" : steps[status?.step ?? 0];

  if (!tab.url?.startsWith("https://open.spotify.com")) {
    $("title").textContent = "";
    $("verdict").textContent = "";
    $("message").textContent = "Open open.spotify.com in this tab and play a song.";
  }
}

show((await chrome.storage.local.get("status")).status);
chrome.storage.onChanged.addListener((changes) => changes.status && show(changes.status.newValue));
