const API_URL = "https://eitanturok--spotify-or-slopify-detector-detect.us-east.modal.run";

const results = {};
const badge = document.createElement("span");
badge.style.cssText = "display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; font: 700 12px system-ui; white-space: nowrap";

const save = (song, status) => chrome.storage.local.set({ status: { song, title: document.title, ...status } });

async function check(song, album, title) {
  try {
    save(song, { step: 1 });
    const html = await (await fetch(`/embed/album/${album}`)).text();
    const data = new DOMParser().parseFromString(html, "text/html").getElementById("__NEXT_DATA__")?.textContent;
    const tracks = JSON.parse(data ?? "{}").props?.pageProps?.state?.data?.entity?.trackList ?? [];
    const preview = tracks.find((track) => track.title === title)?.audioPreview?.url;
    if (!preview) return { error: "Spotify doesn't have a 30-second preview of this song, so we can't check it." };

    save(song, { step: 2 });
    const response = await fetch(`${API_URL}?preview=${encodeURIComponent(preview)}`);
    if (!response.ok) throw new Error(`detector returned ${response.status}`);
    return { probability: (await response.json()).ai_probability };
  } catch (error) {
    console.error("[spotify-or-slopify]", error);
    return { error: "Couldn't reach the AI detector. Try again in a minute." };
  }
}

function render(result) {
  const { label, color, mouth } = level(result && (result.probability ?? null));
  const percent = Math.round(result?.probability * 100);
  badge.innerHTML = robot(mouth, 18) + (isNaN(percent) ? "" : `${percent}%`);
  badge.title = isNaN(percent) ? label : `${label}: ${percent}% chance it's AI (judged from Spotify's 30-second preview)`;
  badge.style.color = color;
}

async function update() {
  const widget = document.querySelector('[data-testid^="now-playing-widget"]');
  const link = widget?.querySelector('[data-testid="context-item-link"]');
  const album = link?.getAttribute("href")?.match(/album\/(\w+)/)?.[1];
  if (!album) return;
  const title = link.textContent.trim();
  const song = `${album}/${title}`;

  if (!badge.isConnected) {
    const addButton = widget.querySelector("button[aria-label]:not([data-testid])");
    addButton ? addButton.after(badge) : widget.append(badge);
  }
  if (badge.dataset.song === song) return;

  badge.dataset.song = song;
  render(undefined);
  results[song] ??= check(song, album, title);
  const result = await results[song];
  if (result.error) delete results[song];
  if (badge.dataset.song !== song) return;
  render(result);
  save(song, { step: 3, ...result });
}

new MutationObserver(update).observe(document.body, { childList: true, subtree: true, characterData: true });
