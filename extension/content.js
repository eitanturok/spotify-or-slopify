const API_URL = "https://eitanturok--spotify-or-slopify-detector-detect.us-east.modal.run";

const scores = {};
const badge = document.createElement("span");
badge.style.cssText = "display: inline-flex; align-items: center; gap: 4px; margin-left: 8px; font: 700 12px system-ui; white-space: nowrap";

const robot = (mouth) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 9V2.5q3.5 1.2 3.2 5" stroke="currentColor" stroke-width="1.8"/>
  <rect x="1.5" y="12" width="3" height="6" rx="1.5" fill="currentColor"/><rect x="19.5" y="12" width="3" height="6" rx="1.5" fill="currentColor"/>
  <rect x="4" y="8.5" width="16" height="13" rx="4.5" fill="currentColor"/>
  <circle cx="9" cy="13.5" r="1.6" fill="#121212"/><circle cx="15" cy="13.5" r="1.6" fill="#121212"/>
  <path d="${mouth}" stroke="#121212" stroke-width="1.5"/>
</svg>`;

async function score(track) {
  const embed = await (await fetch(`/embed/track/${track}`)).text();
  const preview = embed.match(/"audioPreview":\{"url":"(.*?)"/)?.[1];
  if (!preview) return null;
  const response = await fetch(`${API_URL}?preview=${encodeURIComponent(preview)}`);
  return (await response.json()).ai_probability ?? null;
}

function render(probability) {
  const percent = Math.round(probability * 100);
  const [label, color, mouth] =
    probability === undefined ? ["Checking", "#535353", "M10 17h.01M12 17h.01M14 17h.01"] :
    probability === null ? ["No preview available", "#535353", "M9.5 17h5"] :
    probability < 1 / 3 ? ["Human", "#1db954", "M9.5 16.5q2.5 2 5 0"] :
    probability < 2 / 3 ? ["Unsure", "#f5c518", "M9.5 17h5"] : ["AI", "#e5484d", "M9 17l1.5-1.2 1.5 1.2 1.5-1.2 1.5 1.2"];
  badge.innerHTML = robot(mouth) + (probability == null ? "" : `${percent}%`);
  badge.title = probability == null ? label : `${label}: ${percent}% likely AI-generated`;
  badge.style.color = color;
}

setInterval(async () => {
  const widget = document.querySelector('[data-testid="now-playing-widget"]');
  const hrefs = [...(widget?.querySelectorAll("a") ?? [])].map((a) => decodeURIComponent(a.href));
  const track = hrefs.map((href) => href.match(/track[:/]([A-Za-z0-9]{22})/)?.[1]).find(Boolean);
  if (!track) return;

  if (!badge.isConnected) {
    const addButton = widget.querySelector('[data-testid="add-button"]');
    addButton ? addButton.after(badge) : widget.append(badge);
  }
  if (badge.dataset.track === track) return;

  badge.dataset.track = track;
  render(undefined);
  scores[track] ??= score(track).catch(() => null);
  const probability = await scores[track];
  if (badge.dataset.track === track) render(probability);
}, 1000);
