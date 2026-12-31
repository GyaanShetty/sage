/* global SAGE, chrome, importScripts */
importScripts("config.js");

/** The badge is how much of the water goal is in, so it can be read without opening anything. */
async function refresh() {
  try {
    const r = await fetch(`${SAGE.home}/api/webhook/glance`, { headers: { Authorization: `Bearer ${SAGE.key}` } }), j = await r.json();
    if (!j.ok) throw new Error(j.error);
    await chrome.storage.local.set({ glance: j.data });
    await chrome.action.setBadgeText({ text: `${Math.min(999, Math.round((j.data.water / j.data.waterGoal) * 100))}%` });
  } catch { await chrome.action.setBadgeText({ text: "" }); }
}
chrome.runtime.onInstalled.addListener(() => {
  chrome.action.setBadgeBackgroundColor({ color: "#2a2a2a" }); chrome.action.setBadgeTextColor({ color: "#f2f2f2" });
  chrome.contextMenus.create({ id: "read", title: "Save this page to SAGE", contexts: ["page", "link"] });
  chrome.contextMenus.create({ id: "ask", title: "Ask SAGE about “%s”", contexts: ["selection"] });
  chrome.contextMenus.create({ id: "side", title: "Keep SAGE at the side", contexts: ["action"] });
  chrome.alarms.create("refresh", { periodInMinutes: 20 }); void refresh();
});
chrome.runtime.onStartup.addListener(() => { chrome.alarms.create("refresh", { periodInMinutes: 20 }); void refresh(); });
chrome.alarms.onAlarm.addListener((a) => { if (a.name === "refresh") void refresh(); });
chrome.contextMenus.onClicked.addListener((c, tab) => {
  if (c.menuItemId === "side" && tab) { void chrome.sidePanel.open({ windowId: tab.windowId }); return; }
  const to = c.menuItemId === "ask" ? `/chat?ask=${encodeURIComponent((c.selectionText || "").slice(0, 1500))}` : `/read?url=${encodeURIComponent(c.linkUrl || c.pageUrl || "")}`;
  void chrome.tabs.create({ url: SAGE.home + to });
});
