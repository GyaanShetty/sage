// Content script: extract ONLY the ticker symbol and report it to the panel.
// ticker.js is injected before this file (see manifest) and sets
// window.MarketMentorTicker.

function currentTicker() {
  const fn = (window.MarketMentorTicker && window.MarketMentorTicker.extractTicker);
  if (!fn) return null;
  return fn(location.host, location.href, document.title);
}

function report() {
  const symbol = currentTicker();
  chrome.runtime.sendMessage({ type: "MM_TICKER", symbol, host: location.host });
}

// Re-report on SPA navigations (these sites change URL without reload).
let lastHref = location.href;
setInterval(() => {
  if (location.href !== lastHref) {
    lastHref = location.href;
    report();
  }
}, 1000);

document.addEventListener("DOMContentLoaded", report);
report();
