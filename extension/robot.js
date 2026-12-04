const robot = (size) => `<svg viewBox="0 0 32 32" width="${size}" height="${size}" style="flex: none">
  <path d="M16 10V4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  <circle cx="16" cy="3.6" r="2.4" fill="currentColor"/>
  <path d="M5.2 17.5a10.8 10.8 0 0 1 21.6 0" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/>
  <rect x="2.2" y="15.5" width="5" height="8.5" rx="2.5" fill="currentColor"/>
  <rect x="24.8" y="15.5" width="5" height="8.5" rx="2.5" fill="currentColor"/>
  <circle cx="16" cy="19.5" r="9.3" fill="currentColor"/>
  <rect x="10" y="16" width="12" height="6" rx="3" fill="#121212"/>
  <circle cx="13.2" cy="19" r="1.5" fill="currentColor"/>
  <circle cx="18.8" cy="19" r="1.5" fill="currentColor"/>
  <path d="M13 25.3h6" stroke="#121212" stroke-width="1.6" stroke-linecap="round"/>
</svg>`

const level = (probability) =>
  probability === undefined ? { label: "Checking…", color: "#6a6a6a" } :
  probability === null ? { label: "Can't check this song", color: "#4d4d4d" } :
  probability < 0.05 ? { label: "Sounds human-made", color: "#8a8a8a" } :
  probability < 0.5 ? { label: "Hard to tell", color: "#f5a623", showPercent: true } :
  { label: "Likely AI-generated", color: "#e5484d", showPercent: true }
