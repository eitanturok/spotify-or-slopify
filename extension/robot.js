const robot = (mouth, size) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke-linecap="round" stroke-linejoin="round">
  <path d="M12 9V2.5q3.5 1.2 3.2 5" stroke="currentColor" stroke-width="1.8"/>
  <rect x="1.5" y="12" width="3" height="6" rx="1.5" fill="currentColor"/><rect x="19.5" y="12" width="3" height="6" rx="1.5" fill="currentColor"/>
  <rect x="4" y="8.5" width="16" height="13" rx="4.5" fill="currentColor"/>
  <circle cx="9" cy="13.5" r="1.6" fill="#121212"/><circle cx="15" cy="13.5" r="1.6" fill="#121212"/>
  <path d="${mouth}" stroke="#121212" stroke-width="1.5"/>
</svg>`;

const level = (probability) =>
  probability === undefined ? { label: "Checking…", color: "#535353", mouth: "M10 17h.01M12 17h.01M14 17h.01" } :
  probability === null ? { label: "Can't check this song", color: "#535353", mouth: "M9.5 17h5" } :
  probability < 1 / 3 ? { label: "Sounds human-made", color: "#1db954", mouth: "M9.5 16.5q2.5 2 5 0" } :
  probability < 2 / 3 ? { label: "Hard to tell", color: "#f5c518", mouth: "M9.5 17h5" } :
  { label: "Likely AI-generated", color: "#e5484d", mouth: "M9 17l1.5-1.2 1.5 1.2 1.5-1.2 1.5 1.2" };
