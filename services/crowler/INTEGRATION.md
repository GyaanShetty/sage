# Stock Crowler — integration guide for `sage`

This folder vendors **Stock Crowler** (upstream: https://github.com/GyaanShetty/stockcrowler),
a local-first Indian-market research crawler. `sage` (a Next.js app) runs it as a
**separate Python service** and talks to it over a local HTTP API. Nothing here is
imported into the TypeScript build.

> **Scope / compliance.** Read-only. It never places trades and never emits
> personalized investment advice — only crawled data (prices, news) and grounded,
> education-only research framings. Keep that boundary when wiring it into `sage`.

## Layout

| Path | What it is |
|------|------------|
| `core/` | The FastAPI backend + crawlers + analytics (**this is what `sage` calls**). |
| `desktop/` | A standalone Tauri/React desktop UI. Not used by `sage`; kept for reference. |
| `extension/` | A browser extension. Not used by `sage`. |
| `docs/` | Design notes. |

If you only want the service, `core/` is the sole folder `sage` needs.

## Run the service locally

```bash
cd services/crowler/core
python3.12 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8787
```

It binds `127.0.0.1` only and writes a local SQLite DB (override with `MM_DB_PATH`).
First run has no prices/news until you pull data: `POST /market/refresh` (or run the
crawlers in `core/app/crawlers/`).

### Secrets

AI prose in `/digest` is optional. The service reads an Anthropic key from the OS
keychain (service `market-mentor`, key `anthropic_api_key`) at request time; with no
key it falls back to a deterministic, grounded template. **Never** commit a key — keep
it in the keychain or inject it in your deploy environment.

## How `sage` calls it

Point a server-side env var at the service and fetch from `sage`'s API routes /
server components (not the browser):

```ts
// e.g. lib/crowler.ts
const CROWLER_URL = process.env.CROWLER_URL ?? "http://127.0.0.1:8787";
export const crowler = {
  pulse:   ()               => fetch(`${CROWLER_URL}/market/pulse`).then(r => r.json()),
  movers:  (n = 6)          => fetch(`${CROWLER_URL}/markets/movers?limit=${n}`).then(r => r.json()),
  quote:   (s: string)      => fetch(`${CROWLER_URL}/quote/${encodeURIComponent(s)}`).then(r => r.json()),
  search:  (q: string)      => fetch(`${CROWLER_URL}/tickers/search?q=${encodeURIComponent(q)}`).then(r => r.json()),
  ticker:  (s: string)      => fetch(`${CROWLER_URL}/ticker/${encodeURIComponent(s)}/context`).then(r => r.json()),
  digest:  (body: unknown)  => fetch(`${CROWLER_URL}/digest`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then(r => r.json()),
  refresh: ()               => fetch(`${CROWLER_URL}/market/refresh`, { method: "POST" }).then(r => r.json()),
};
```

Add `CROWLER_URL` to `env.example`.

### Endpoints `sage` is most likely to use

| Method & path | Returns |
|---|---|
| `GET /health` | liveness |
| `GET /market/pulse` | market-breadth snapshot (advancers/decliners, avg move) |
| `GET /markets/movers?limit=N` | top gainers/losers (neutral context) |
| `GET /quote/{symbol}` | latest close for one symbol |
| `GET /tickers/search?q=` | symbol autocomplete over ~2,900 names |
| `GET /ticker/{symbol}/context` | price + sector + news + "what this is" |
| `GET /news` | recent crawled headlines |
| `POST /digest` | goals → grounded research digest (allocation framework + reasons + sources) |
| `POST /market/refresh` | re-pull latest EOD prices + news |

The full surface is in `core/app/main.py`.

## Deploy note

On Vercel, `sage` runs this service itself, as the Python function `api/nse.py`. The
disk there is temporary and the address public, so `core/app/hosted.py` keeps the
SQLite file in a private Supabase bucket and requires a token on every request.

It still runs anywhere else as an ordinary process. If that address can be reached
from the internet, set `MM_API_TOKEN`; without it the service trusts every caller.
