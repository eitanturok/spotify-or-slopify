const API_URL = "https://eitanturok--spotify-or-slopify-detector-detect.us-east.modal.run";

const results = {};
const badge = document.createElement("span");
badge.style.cssText = "display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; font: 700 12px system-ui; white-space: nowrap";

const save = (track, status) => chrome.storage.local.set({ status: { track, title: document.title, ...status } });

async function check(track) {
  try {
    save(track, { step: 1 });
    const embed = await (await fetch(`/embed/track/${track}`)).text();
    const preview = embed.match(/"audioPreview":\{"url":"(.*?)"/)?.[1];
    if (!preview) return { error: "Spotify doesn't have a sample of this song, so we can't check it." };

    save(track, { step: 2 });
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
  badge.title = isNaN(percent) ? label : `${label}: ${percent}% chance it's AI`;
  badge.style.color = color;
}

setInterval(async () => {
  const bar = document.querySelector('[data-testid="now-playing-widget"], [aria-label="Now playing bar"]');
  const hrefs = [...(bar?.querySelectorAll("a[href]") ?? [])].map((a) => decodeURIComponent(a.href));
  const track = hrefs.map((href) => href.match(/track[:/]([A-Za-z0-9]{22})/)?.[1]).find(Boolean);
  if (!track) return;

  if (!badge.isConnected) {
    const addButton = bar.querySelector('[data-testid="add-button"]');
    addButton ? addButton.after(badge) : bar.append(badge);
  }
  if (badge.dataset.track === track) return;

  badge.dataset.track = track;
  render(undefined);
  results[track] ??= check(track);
  const result = await results[track];
  if (result.error) delete results[track];
  if (badge.dataset.track !== track) return;
  render(result);
  save(track, { step: 3, ...result });
}, 1000);
