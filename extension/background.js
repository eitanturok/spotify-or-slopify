let offscreen;

chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (!message.preview) return;
  offscreen ??= chrome.offscreen
    .createDocument({ url: "offscreen.html", reasons: ["WORKERS"], justification: "Runs the AI music detector on your computer" })
    .catch(() => {});
  offscreen.then(() => chrome.runtime.sendMessage({ target: "offscreen", preview: message.preview })).then(reply);
  return true;
});
