# Stock Crowler → Full Investment App (v2) — Design

Date: 2026-12-21
Status: approved by owner ("Go, build it"), built incrementally in slices.

## Intent / why

Turn Stock Crowler from a 5-symbol demo into a full, local-first investment
*decision-support* app: crawl the whole market (prices, tickers, news, NAVs,
filings, fundamentals), X-ray the owner's portfolio, and present **established
model allocations + gap analysis** against the owner's needs/risk profile, with
AI used to *explain* (never to compute or to pick). The owner makes every call;
the app never executes anything.

## Goals

- Crawl & browse the **full NSE/BSE universe**, not a hand-picked list.
- Surface everything already crawled (news, NAVs, filings, alerts, learning) in
  a real multi-tab UI.
- **Markets**: full-universe ticker search, top movers, live news feed.
- **Portfolio X-ray**: diversification / concentration score vs a chosen
  benchmark, with plain-English, sourced reasons.
- **Plan**: a risk questionnaire → one of several **public model allocation
  templates** (asset-class + sector-cap level), shown *with sources*, plus how
  the owner's current mix differs. Education, not a buy list.
- AI layer (existing Claude/Ollama + injection guard) explains and narrates;
  **never does arithmetic and never names securities to buy/sell**.
- Extension works on **any** ticker with richer, sourced context.

## Non-goals

- No order placement, no broker write APIs, no auto-rebalancing. Read-only.
- No paid data tiers required (free NSE bhavcopy, AMFI, RSS, BSE; Kite read-only
  for holdings only).

## Anti-goals (the hard compliance boundary)

- **No personalized investment advice.** The app must never output "buy/sell
  these specific securities in these weights for *you*." Model templates stay at
  the asset-class / sector-cap / index-fund level and are presented as public
  educational frameworks with sources and the SEBI disclaimer. Security-level
  numbers are shown only for (a) what the owner already holds and (b) neutral
  market data (prices, news, filings) — never as a recommendation.
- The LLM never performs the arithmetic behind any number shown.
- Every advice-adjacent screen carries the "educational / not SEBI-registered
  advice" label and its sources.

## Constraints

- Python 3.12 / FastAPI / SQLite backend; Tauri+React/Vite frontend; all local.
- Deterministic analytics in code; LLM only explains computed facts.
- `prices` table stores OHLC (no prev-close) → "today's move" = intraday
  open→close %, labelled as such, until a prev-close column is added later.

## Approach

Build **incrementally on the existing foundation** (crawlers, analytics,
LLM/guard, DB all exist; the UI hides them). Ship working vertical slices so
progress is visible, rather than a big-bang rewrite. Rejected: (a) rewrite from
scratch — throws away a tested engine; (b) backend-only — owner can't *see*
progress, which is the whole complaint.

## Build order (slices)

1. **Markets** — `/markets/movers`, `/tickers/search`, any-symbol
   `/ticker/{sym}/context` (+price+news); UI Markets tab (search, movers, news).
   ← this slice.
2. **Portfolio X-ray** — concentration (HHI) + diversification score vs
   benchmark; UI panel with sourced reasons.
3. **Plan** — risk questionnaire → public model templates + gap vs current mix.
4. **Feeds & Learn** — filings + alerts feed, due concept cards in UI.
5. **Extension v2** — any ticker, richer sourced cards.
6. **AI explain** — grounded narratives on X-ray/Plan via existing LLM+guard.

## Left to the builder

- Exact ranking/formatting of movers and search; benchmark set for X-ray;
  the specific public model templates (document each template's source).
