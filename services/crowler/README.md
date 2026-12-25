# Market Mentor

A personal, local-first app that crawls Indian market data, teaches investing
through your own holdings, and reviews your portfolio with reasoned, sourced
options. **It never places trades.** Read-only, always.

> Educational and decision-support tool, not SEBI-registered investment advice.

## Architecture

| Layer | Stack | Status |
|-------|-------|--------|
| `core/` | Python · FastAPI · SQLite | **M1–M6 ✅** |
| `desktop/` | Tauri · React · TypeScript | **M1 ✅** (web UI runnable; Tauri shell scaffolded) |
| `extension/` | Chrome MV3 side panel | **M5 ✅** |

Everything stays on your machine. Only the LLM layer (later milestones) ever
makes a network call off-box, and only with the minimum data needed.

## Milestones

1. **M1 ✅** Core, storage, holdings sync, EOD prices, XIRR/allocation dashboard
2. **M2 ✅** News/filings crawler (RSS, defusedxml-hardened), entity linking, alerts (2σ moves, filings, drift)
3. **M3 ✅** Learning engine: event-triggered concept cards, 3-question quizzes, SM-2 spaced repetition, journal with 3/6/12-month resurfacing, "explain like I hold it"
4. **M4 ✅** Provider-agnostic LLM (Claude default / Ollama), prompt-injection guard, grounded weekly review (no-citation-no-claim), deterministic scenario sandbox
5. **M5 ✅** Chrome MV3 side panel — reads only the ticker symbol
6. **M6 ✅** Computed fundamental ratios, FIFO LTCG/STCG tax view + loss-harvest candidates, mutual-fund look-through

**Test coverage:** 50 pytest (core) + 4 vitest (desktop) + 5 node tests (extension) = **59 passing**.

**Live-verified** (`core/scripts/smoke_live.py`, run from a datacenter IP): AMFI
NAV ✅ 14,540 rows · NSE bhavcopy ✅ 2,978 rows · News RSS ✅ 120 headlines · BSE
announcements ❌ (gates datacenter IPs — run from a residential IP). The full
API booted and served real NSE closes end-to-end (live P&L, allocation, FIFO
LTCG/STCG tax view, NAVs).

### Guardrails honoured throughout
No order/trade endpoints anywhere · read-only broker interface · all arithmetic
in deterministic Python (the LLM only explains) · crawled text passed as quoted
untrusted data · secrets in the OS keychain · local-first (only grounded LLM
calls leave the machine) · persistent "not SEBI-registered advice" labelling ·
no price targets/predictions.

## Data sources (decided for M1)

- **Holdings / transactions:** Zerodha Kite Connect **free tier**, read-only
  scopes only. No order endpoints exist in the codebase.
- **EOD prices:** **free NSE UDiFF bhavcopy** (zipped CSV, cached, rate-limited
  ≤1 req/s, real User-Agent). The paid Kite history tier (~₹500/mo) stays OFF.
- Fundamentals, NAVs, news → later milestones (see the pre-work notes).

See `core/README.md` for how to run it.
