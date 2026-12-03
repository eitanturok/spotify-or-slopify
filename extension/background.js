chrome.runtime.onMessage.addListener(async (message) => {
  if (message.type === "start") {
    await chrome.storage.local.set({ check: { status: "listening", title: message.title } });
    chrome.action.setBadgeText({ text: "" });

    if (!(await chrome.offscreen.hasDocument())) {
      await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["USER_MEDIA"],
        justification: "Record the Spotify tab's audio",
      });
    }
    chrome.runtime.sendMessage({ type: "record", streamId: message.streamId });
  }

  if (message.type === "update") {
    const { check } = await chrome.storage.local.get("check");
    await chrome.storage.local.set({ check: { ...check, ...message } });

    if (message.status === "done") {
      const isAI = message.ai_probability > 0.5;
      chrome.action.setBadgeText({ text: isAI ? "AI" : "OK" });
      chrome.action.setBadgeBackgroundColor({ color: isAI ? "#e5484d" : "#1db954" });
    }
  }
});
