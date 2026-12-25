// Service worker: open the side panel on the toolbar click and relay the last
// seen ticker to the panel.
let lastTicker = { symbol: null, host: null };

chrome.runtime.onInstalled.addListener(() => {
  if (chrome.sidePanel && chrome.sidePanel.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === "MM_TICKER") {
    lastTicker = { symbol: msg.symbol, host: msg.host };
    // Forward to the panel if it's listening.
    chrome.runtime.sendMessage({ type: "MM_TICKER_UPDATE", ...lastTicker });
  }
  if (msg.type === "MM_GET_TICKER") {
    sendResponse(lastTicker);
  }
  return true;
});
