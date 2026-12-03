const API_URL = "https://eitanturok--spotify-or-slopify-detector-detect.us-east.modal.run";

const results = {};
const badge = document.createElement("span");
badge.style.cssText = "position: absolute; z-index: 1; transform: translateX(-50%); display: flex; align-items: center; font: 700 11px system-ui; white-space: nowrap";
const pulse = badge.animate([{ opacity: 1 }, { opacity: 0.3 }], { duration: 700, iterations: Infinity, direction: "alternate" });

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
  const probability = result && (result.probability ?? null);
  const { label, color, showPercent } = level(probability);
  const percent = Math.round(probability * 100);
  const percentText = showPercent ? `<span style="position: absolute; right: 100%; margin-right: 3px">${percent}%</span>` : "";
  badge.innerHTML = percentText + robot(16);
  badge.title = probability == null ? label : `${label}: ${percent}% chance it's AI (judged from Spotify's 30-second preview)`;
  badge.style.color = color;
  probability === undefined ? pulse.play() : pulse.cancel();
}

async function update() {
  const widget = document.querySelector('[data-testid^="now-playing-widget"]');
  const link = widget?.querySelector('[data-testid="context-item-link"]');
  const album = link?.getAttribute("href")?.match(/album\/(\w+)/)?.[1];
  if (!album) return;
  const title = link.textContent.trim();
  const song = `${album}/${title}`;

  const addButton = widget.querySelector("button[aria-label]:not([data-testid])");
  if (!addButton) return;
  if (badge.previousElementSibling !== addButton) addButton.after(badge);
  badge.style.left = `${addButton.offsetLeft + addButton.offsetWidth / 2}px`;
  badge.style.top = `${addButton.offsetTop + addButton.offsetHeight + 2}px`;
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
