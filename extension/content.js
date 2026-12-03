const API_URL = "https://eitanturok--spotify-or-slopify-detector-detect.us-east.modal.run";

const scores = {};
const badge = document.createElement("span");
badge.style.cssText = "margin-left: 8px; padding: 2px 8px; border-radius: 99px; color: #000; font: 700 12px system-ui; white-space: nowrap";

async function score(track) {
  const embed = await (await fetch(`/embed/track/${track}`)).text();
  const preview = embed.match(/"audioPreview":\{"url":"(.*?)"/)?.[1];
  if (!preview) return null;
  const response = await fetch(`${API_URL}?preview=${encodeURIComponent(preview)}`);
  return (await response.json()).ai_probability ?? null;
}

function render(probability) {
  const percent = Math.round(probability * 100);
  const [label, color] =
    probability === undefined ? ["Checking", "#535353"] :
    probability === null ? ["No preview available", "#535353"] :
    probability < 1 / 3 ? ["Human", "#1db954"] :
    probability < 2 / 3 ? ["Unsure", "#f5c518"] : ["AI", "#e5484d"];
  badge.textContent = probability == null ? "🤖 …" : `🤖 ${percent}%`;
  badge.title = probability == null ? label : `${label}: ${percent}% likely AI-generated`;
  badge.style.background = color;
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
