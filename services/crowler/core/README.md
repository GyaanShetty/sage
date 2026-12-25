# Market Mentor — Core (M1)

FastAPI service owning crawling, storage and deterministic analytics. SQLite,
local-first. **Read-only** with respect to your broker.

## Run

```bash
cd core
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt

# Start the local API (binds to 127.0.0.1 only)
python -m app.main
# -> http://127.0.0.1:8787
```

Defaults to the bundled **sample** portfolio so it runs with no credentials.

## Using your real Zerodha holdings (free tier, read-only)

Obtain a Kite access token via the daily login flow, then store secrets in the
OS keychain (never in a file or env in plaintext):

```python
import keyring
keyring.set_password("market-mentor", "kite_api_key", "<your_api_key>")
keyring.set_password("market-mentor", "kite_access_token", "<today's_token>")
```

```bash
MM_BROKER=kite python -m app.main
```

## Endpoints

| Method | Path | Purpose |
|--------|------|---------|
| GET  | `/health` | liveness + active broker |
| POST | `/sync` | pull holdings + transactions into storage |
| GET  | `/holdings` | holdings with invested / market value |
| GET  | `/portfolio/summary` | value, P&L, overall XIRR |
| GET  | `/portfolio/allocation?dimension=sector\|stock\|cap` | allocation % |
| GET  | `/portfolio/xirr` | per-symbol + overall XIRR |
| GET  | `/sources` | crawler health table |
| GET  | `/news?limit=` | stored headlines (snippets only, never full text) |
| GET  | `/alerts` | unacknowledged alerts |
| POST | `/alerts/evaluate` | compute drift alerts vs stored targets |
| GET  | `/learn/curriculum` · `/learn/due` | concept map + due reviews/journal |
| POST | `/learn/grade` | record a quiz result (SM-2) |
| GET  | `/learn/explain?metric=&symbol=` | "what does this mean for me?" |
| POST | `/journal` | record a 2-line thesis (resurfaces at 3/6/12m) |
| POST | `/scenario` | what-if move: new allocation, concentration, est. tax |
| GET  | `/tax/view` | realised + unrealised STCG/LTCG, loss-harvest candidates |
| GET  | `/ticker/{symbol}/context` | used by the Chrome extension side panel |
| GET  | `/nav?limit=` | latest mutual-fund NAVs (AMFI) |
| GET  | `/filings?limit=` | stored corporate filings |
| GET  | `/fundamentals/{symbol}` | computed ratios (P/E, P/B, ROE, D/E) from stored inputs |
| POST | `/fundamentals/import` | ingest your own fundamentals CSV `{ "csv": "symbol,period,metric,value\\n..." }` |

## Live smoke test

```bash
python scripts/smoke_live.py   # the only script that hits the network
```

Last run from a datacenter IP: **AMFI NAV ✅ (14,540 rows), NSE bhavcopy ✅
(2,978 rows), News RSS ✅ (120 headlines), BSE announcements ❌ (endpoint gates
datacenter traffic — run from a residential IP).** All parsers are unit-tested
regardless of live reachability.

Run the background scheduler (pre-market news sweep, EOD pull) with
`MM_SCHEDULER=1 python -m app.main`.

The grounded weekly review (M4) needs an Anthropic key in the keychain
(`anthropic_api_key`) or `MM_LLM=ollama`; it is the only feature that makes an
off-machine call, and only on demand.

## EOD prices (free bhavcopy)

```python
from datetime import date
from app.db import session
from app.crawlers.bhavcopy import run_eod_pull

with session() as conn:
    run_eod_pull(conn, date(2024, 5, 10))   # idempotent, cached, rate-limited
```

`/holdings` and `/portfolio/summary` fill `last_price` from the most recent
stored bhavcopy close when the broker supplies none.

## Design notes / guardrails

- No order/trade endpoints anywhere. The `BrokerAdapter` interface is read-only.
- All analytics (XIRR, allocation, corporate-action adjustment) are deterministic
  Python — no LLM does arithmetic.
- Every stored row carries `source` + `fetched_at`.
- Corporate-action-aware prices: `app/corporate_actions/adjust.py` back-adjusts
  for splits/bonuses so returns are correct; dividends are excluded from the
  price-return series (total-return handling comes later).

## Tests

```bash
python -m pytest -q      # 14 tests: xirr, corporate actions, bhavcopy parse, allocation, API
```
