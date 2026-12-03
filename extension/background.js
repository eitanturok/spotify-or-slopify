chrome.runtime.onMessage.addListener(async (message) => {
  if (!message.streamId) return chrome.storage.local.set({ check: message });

  await chrome.offscreen.closeDocument().catch(() => {});
  await chrome.offscreen.createDocument({
    url: "offscreen.html?" + new URLSearchParams(message),
    reasons: ["USER_MEDIA"],
    justification: "Record the Spotify tab's audio",
  });
});
