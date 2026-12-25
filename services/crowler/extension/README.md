# Market Mentor — Chrome extension (M5)

A Manifest V3 side panel. When you're on a stock page (Kite, Screener.in,
TradingView, Moneycontrol, Tickertape) it reads **only the ticker symbol** from
the URL/title, asks your **local** core (`127.0.0.1:8787`) for context, and
shows *what this is, how it fits your portfolio, and what to learn here*.

It never scrapes the page's data (no prices, holdings, charts) and never
touches order or trade controls.

## Load it

1. Start the core: `cd core && python -m app.main`.
2. Chrome → `chrome://extensions` → enable Developer mode → **Load unpacked** →
   select this `extension/` folder.
3. Open a stock page and click the Market Mentor toolbar icon to open the panel.

## Files

- `ticker.js` — pure ticker-extraction logic (unit-tested in `core`/`desktop`-style tests).
- `content.js` — runs the extraction and reports the symbol only.
- `background.js` — service worker; relays the symbol, opens the panel.
- `panel.html` / `panel.js` — the side panel UI; calls the local core.
