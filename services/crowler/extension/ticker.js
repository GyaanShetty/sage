// Ticker extraction — the ONLY thing this extension reads from a page.
// It inspects the URL and a couple of well-known DOM spots for the symbol.
// It does NOT read prices, holdings, charts, or any other page data, and it
// never interacts with order/trade controls.
//
// Exported as a pure function so it can be unit-tested without a browser.
(function (root) {
  function cleanup(sym) {
    if (!sym) return null;
    sym = sym.trim().toUpperCase();
    // Keep plausible NSE/BSE symbols only (letters, digits, &, -).
    if (!/^[A-Z0-9&\-]{1,20}$/.test(sym)) return null;
    return sym;
  }

  function extractTicker(host, url, title) {
    host = (host || "").replace(/^www\./, "");
    const u = url || "";

    // Screener.in: /company/INFY/ or /company/INFY/consolidated/
    if (host.includes("screener.in")) {
      const m = u.match(/\/company\/([A-Za-z0-9&\-]+)/);
      if (m) return cleanup(m[1]);
    }

    // Tickertape: /stocks/...-INFY  or ?ticker=INFY
    if (host.includes("tickertape.in")) {
      const m = u.match(/[?&]ticker=([A-Za-z0-9&\-]+)/) ||
                u.match(/\/stocks\/[^/]*-([A-Za-z0-9]+)\/?/);
      if (m) return cleanup(m[1]);
    }

    // TradingView: /symbols/NSE-INFY/ or /chart/?symbol=NSE:INFY
    if (host.includes("tradingview.com")) {
      const m = u.match(/symbol=(?:NSE|BSE)[:\-]([A-Za-z0-9&\-]+)/i) ||
                u.match(/\/symbols\/(?:NSE|BSE)-([A-Za-z0-9&\-]+)/i);
      if (m) return cleanup(m[1]);
    }

    // Kite: /chart/web/... often carries the symbol in the title.
    if (host.includes("kite.zerodha.com")) {
      const m = (title || "").match(/\b([A-Z0-9&\-]{2,20})\b/);
      if (m) return cleanup(m[1]);
    }

    // Moneycontrol: symbol usually in the last URL slug, uppercased in title.
    if (host.includes("moneycontrol.com")) {
      const m = (title || "").match(/\(([A-Z0-9&\-]{2,20})\)/);
      if (m) return cleanup(m[1]);
    }

    return null;
  }

  const api = { extractTicker, cleanup };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.MarketMentorTicker = api;
})(typeof window !== "undefined" ? window : globalThis);
