"""Local REST API for Market Mentor (M1).

Binds to 127.0.0.1 only — nothing is exposed off the machine, unless it is
hosted, and then only to whoever holds the token (see app/hosted.py). Read-only with
respect to the broker; the only writes are into the local SQLite store.
"""
from __future__ import annotations

from datetime import date

from pydantic import BaseModel
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app import __version__, hosted
from app.alerts import drift_alerts, store_alerts
from app.analytics.allocation import SECTOR_MAP, allocation, holding_xirr
from app.config import settings
from app.db import session
from app.learning import (
    add_journal_entry, due_reviews, explain_like_i_hold_it, grade_concept,
    journal_due, seed_concepts,
)
from app.learning.curriculum import BY_SLUG, cards_for_event
from app.analytics.xray import xray as portfolio_xray
from app.explain import explain_plan, explain_xray
from app.digest import build_digest
from app.plan import QUESTIONNAIRE, evaluate as plan_evaluate
from app.markets import (
    latest_close, market_pulse, movers as mkt_movers, search_tickers, symbol_news,
)
from app.repo import apply_latest_prices, load_holdings, load_transactions
from app.scenario import scenario
from app.sync import sync_portfolio
from app.tax import estimate_tax, match_fifo, realised_summary, unrealised_view

app = FastAPI(title="Market Mentor Core", version=__version__)

# The Tauri dev server (Vite) runs on localhost; allow it in dev.
app.add_middleware(
    CORSMiddleware,
    # Local-first app: allow any localhost/127.0.0.1 origin (Vite, the desktop
    # shell, and the extension panel loaded as a local page) plus the Tauri
    # scheme. Nothing is exposed beyond the machine (server binds to 127.0.0.1).
    allow_origin_regex=r"^(https?://(localhost|127\.0\.0\.1)(:\d+)?|tauri://localhost)$",
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)
app.middleware("http")(hosted.gate)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "version": __version__, "broker": settings.broker_provider}


class DigestRequest(BaseModel):
    goal_text: str = ""
    horizon: str = "medium"       # short | medium | long
    risk: str = "medium"          # low | medium | high
    monthly_amount: float | None = None
    constraints: str = ""


@app.post("/digest")
def digest(req: DigestRequest) -> dict:
    """The core flow: describe a plan -> scan news + market -> grounded digest."""
    with session() as conn:
        return build_digest(
            conn,
            goal_text=req.goal_text,
            horizon=req.horizon,
            risk=req.risk,
            monthly_amount=req.monthly_amount,
            constraints=req.constraints,
        )


@app.post("/sync")
def sync() -> dict:
    with session() as conn:
        return sync_portfolio(conn)


@app.get("/holdings")
def holdings() -> list[dict]:
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
    out = []
    for h in hs:
        out.append({
            **h.model_dump(),
            "invested": round(h.invested, 2),
            "market_value": round(h.market_value, 2) if h.market_value else None,
        })
    return out


@app.get("/portfolio/summary")
def summary() -> dict:
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
        txns = load_transactions(conn)
    invested = sum(h.invested for h in hs)
    mv = sum((h.market_value or h.invested) for h in hs)
    xirrs = holding_xirr(hs, txns, as_of=date.today())
    return {
        "invested": round(invested, 2),
        "market_value": round(mv, 2),
        "pnl": round(mv - invested, 2),
        "pnl_pct": round(100.0 * (mv - invested) / invested, 2) if invested else 0.0,
        "xirr_overall": xirrs.get("overall"),
        "num_holdings": len(hs),
        "disclaimer": "Educational and decision-support tool, not SEBI-registered "
                      "investment advice.",
    }


@app.get("/portfolio/allocation")
def portfolio_allocation(dimension: str = "sector") -> dict:
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
    return {"dimension": dimension, "allocation": allocation(hs, dimension)}


@app.get("/portfolio/xirr")
def portfolio_xirr() -> dict:
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
        txns = load_transactions(conn)
    return holding_xirr(hs, txns)


@app.get("/sources")
def sources() -> list[dict]:
    with session() as conn:
        rows = conn.execute("SELECT * FROM sources ORDER BY name").fetchall()
    return [dict(r) for r in rows]


# ---------------------------------------------------------------------------
# M2: news, alerts
# ---------------------------------------------------------------------------
@app.get("/news")
def news(limit: int = 50) -> list[dict]:
    with session() as conn:
        rows = conn.execute(
            "SELECT * FROM news ORDER BY COALESCE(published_at, fetched_at) DESC "
            "LIMIT ?", (limit,)).fetchall()
    return [dict(r) for r in rows]


class PlanAnswers(BaseModel):
    answers: list[int]


@app.get("/plan/questionnaire")
def plan_questionnaire() -> list[dict]:
    """The risk questionnaire (questions + scored options)."""
    return QUESTIONNAIRE


@app.post("/plan")
def plan_evaluate_view(body: PlanAnswers) -> dict:
    """Map answers to a public model allocation + gap vs visible holdings."""
    with session() as conn:
        holdings = apply_latest_prices(conn, load_holdings(conn))
    return plan_evaluate(body.answers, holdings)


@app.get("/portfolio/xray")
def portfolio_xray_view() -> dict:
    """Concentration + diversification score for the current holdings."""
    with session() as conn:
        holdings = apply_latest_prices(conn, load_holdings(conn))
    return portfolio_xray(holdings)


@app.get("/explain/xray")
def explain_xray_view() -> dict:
    """Grounded plain-English explanation of the X-ray (LLM or offline template)."""
    with session() as conn:
        holdings = apply_latest_prices(conn, load_holdings(conn))
    return explain_xray(portfolio_xray(holdings))


@app.post("/explain/plan")
def explain_plan_view(body: PlanAnswers) -> dict:
    """Grounded plain-English explanation of a Plan result."""
    with session() as conn:
        holdings = apply_latest_prices(conn, load_holdings(conn))
    return explain_plan(plan_evaluate(body.answers, holdings))


@app.get("/markets/movers")
def markets_movers(limit: int = 10) -> dict:
    """Top gainers/losers for the latest trading day (intraday open->close %)."""
    with session() as conn:
        return mkt_movers(conn, limit=limit)


@app.get("/market/pulse")
def market_pulse_view() -> dict:
    """Market breadth for the latest day (advancers/decliners, avg move)."""
    with session() as conn:
        return market_pulse(conn)


@app.get("/quote/{symbol}")
def quote(symbol: str) -> dict:
    """Latest stored close for a symbol (for the watchlist)."""
    with session() as conn:
        q = latest_close(conn, symbol)
    return q or {"symbol": symbol.upper(), "exchange": None, "date": None,
                 "open": None, "close": None}


@app.post("/market/refresh")
def market_refresh() -> dict:
    """Re-pull EOD prices (latest available trading day) and sweep news.
    Resilient: network failures are reported, not raised."""
    from datetime import timedelta

    from app.crawlers.bhavcopy import run_eod_pull
    from app.crawlers.news import run_news_sweep

    prices_added = 0
    price_date = None
    errors: list[str] = []
    with session() as conn:
        today = date.today()
        for off in range(0, 6):  # walk back over weekends/holidays
            d = today - timedelta(days=off)
            try:
                n = run_eod_pull(conn, d)
                if n > 0:
                    prices_added, price_date = n, d.isoformat()
                    break
            except Exception as e:  # noqa: BLE001
                errors.append(f"prices {d.isoformat()}: {e}")
        try:
            news_added = run_news_sweep(conn)
        except Exception as e:  # noqa: BLE001
            news_added = 0
            errors.append(f"news: {e}")
        conn.commit()
    return {"prices_added": prices_added, "price_date": price_date,
            "news_added": news_added, "errors": errors}


@app.get("/tickers/search")
def tickers_search(q: str, limit: int = 20) -> list[dict]:
    """Search the full stored NSE/BSE universe by symbol substring."""
    with session() as conn:
        return search_tickers(conn, q, limit=limit)


@app.get("/alerts")
def get_alerts(unacknowledged_only: bool = True) -> list[dict]:
    q = "SELECT * FROM alerts"
    if unacknowledged_only:
        q += " WHERE acknowledged = 0"
    q += " ORDER BY created_at DESC"
    with session() as conn:
        return [dict(r) for r in conn.execute(q).fetchall()]


@app.post("/alerts/evaluate")
def evaluate_alerts() -> dict:
    """Compute drift alerts from current allocation vs stored targets."""
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
        cur = allocation(hs, "sector")
        tgt_rows = conn.execute(
            "SELECT key, target_pct FROM target_allocation WHERE dimension='sector'"
        ).fetchall()
        target = {r["key"]: r["target_pct"] for r in tgt_rows}
        n = store_alerts(conn, drift_alerts(cur, target)) if target else 0
    return {"new_alerts": n}


# ---------------------------------------------------------------------------
# M3: learning
# ---------------------------------------------------------------------------
@app.get("/learn/curriculum")
def curriculum() -> list[dict]:
    return [{"slug": c.slug, "title": c.title, "node": c.curriculum_node}
            for c in BY_SLUG.values()]


@app.get("/learn/due")
def learn_due() -> dict:
    with session() as conn:
        seed_concepts(conn)
        return {"due_concepts": due_reviews(conn), "journal_due": journal_due(conn)}


@app.get("/learn/cards")
def learn_cards() -> list[dict]:
    """Full concept cards (teaching body + quiz), each with its review status:
    'new' (never studied), 'due' (review date reached), or 'scheduled'."""
    today = date.today().isoformat()
    with session() as conn:
        seed_concepts(conn)
        reviews = {r["slug"]: r["due_date"] for r in conn.execute(
            "SELECT slug, due_date FROM concept_reviews").fetchall()}
    out = []
    for c in BY_SLUG.values():
        if c.slug not in reviews:
            status, due_date = "new", None
        else:
            due_date = reviews[c.slug]
            status = "due" if (due_date and due_date <= today) else "scheduled"
        out.append({
            "slug": c.slug, "title": c.title, "node": c.curriculum_node,
            "body_md": c.body_md, "quiz": c.quiz,
            "status": status, "due_date": due_date,
        })
    return out


class GradeIn(BaseModel):
    slug: str
    grade: int


@app.post("/learn/grade")
def learn_grade(body: GradeIn) -> dict:
    with session() as conn:
        seed_concepts(conn)
        state = grade_concept(conn, body.slug, body.grade)
    return {"slug": body.slug, "interval_days": state.interval,
            "due_date": state.due_date.isoformat() if state.due_date else None}


@app.get("/learn/explain")
def learn_explain(metric: str, symbol: str) -> dict:
    with session() as conn:
        hs = {h.symbol.upper(): h for h in apply_latest_prices(conn, load_holdings(conn))}
    h = hs.get(symbol.upper())
    holding = h.model_dump() if h else {"symbol": symbol.upper()}
    return explain_like_i_hold_it(metric, holding)


class JournalIn(BaseModel):
    symbol: str
    thesis: str


@app.post("/journal")
def journal_add(body: JournalIn) -> dict:
    with session() as conn:
        jid = add_journal_entry(conn, body.symbol, body.thesis)
    return {"id": jid}


# ---------------------------------------------------------------------------
# M4: scenario sandbox (LLM review is a separate CLI/endpoint needing a key)
# ---------------------------------------------------------------------------
class ScenarioIn(BaseModel):
    frm: str
    to: str
    amount: float


@app.post("/scenario")
def run_scenario(body: ScenarioIn) -> dict:
    with session() as conn:
        hs = apply_latest_prices(conn, load_holdings(conn))
    return scenario(hs, body.frm, body.to, body.amount)


# ---------------------------------------------------------------------------
# M6: tax view
# ---------------------------------------------------------------------------
@app.get("/fundamentals/{symbol}")
def fundamentals(symbol: str) -> dict:
    from app.fundamentals import compute_ratios

    with session() as conn:
        hs = {h.symbol.upper(): h for h in apply_latest_prices(conn, load_holdings(conn))}
        h = hs.get(symbol.upper())
        price = (h.last_price or h.avg_cost) if h else None
        return compute_ratios(conn, symbol, price)


@app.post("/fundamentals/import")
def fundamentals_import(body: dict) -> dict:
    """Ingest your own fundamentals CSV (safe, personal-use source)."""
    from app.fundamentals import parse_fundamentals_csv, store_fundamentals

    rows = parse_fundamentals_csv(body.get("csv", ""))
    with session() as conn:
        n = store_fundamentals(conn, rows)
    return {"imported": n}


@app.get("/nav")
def nav(limit: int = 50) -> list[dict]:
    with session() as conn:
        rows = conn.execute(
            "SELECT * FROM nav ORDER BY date DESC LIMIT ?", (limit,)).fetchall()
    return [dict(r) for r in rows]


@app.get("/filings")
def filings(limit: int = 50) -> list[dict]:
    with session() as conn:
        rows = conn.execute(
            "SELECT * FROM filings ORDER BY COALESCE(filed_at, fetched_at) DESC "
            "LIMIT ?", (limit,)).fetchall()
    return [dict(r) for r in rows]


@app.get("/tax/view")
def tax_view(stcg_rate: float = 0.20, ltcg_rate: float = 0.125) -> dict:
    with session() as conn:
        txns = load_transactions(conn)
        hs = apply_latest_prices(conn, load_holdings(conn))
    realised, open_lots = match_fifo(txns)
    realised_sum = realised_summary(realised)
    prices = {h.symbol.upper(): (h.last_price or h.avg_cost) for h in hs}
    unreal = unrealised_view(open_lots, prices)
    return {
        "realised": realised_sum,
        "estimated_tax": estimate_tax(realised_sum, stcg_rate, ltcg_rate),
        **unreal,
        "disclaimer": "Educational only. Verify current tax rates before filing.",
    }


# ---------------------------------------------------------------------------
# M5: extension ticker context
# ---------------------------------------------------------------------------
@app.get("/ticker/{symbol}/context")
def ticker_context(symbol: str) -> dict:
    symbol = symbol.upper()
    with session() as conn:
        hs = {h.symbol.upper(): h for h in apply_latest_prices(conn, load_holdings(conn))}
        total = sum((h.market_value or h.invested) for h in hs.values()) or 1.0
    held = hs.get(symbol)
    sector = SECTOR_MAP.get(symbol, "Unclassified")
    if held:
        wt = 100.0 * (held.market_value or held.invested) / total
        fit = (f"You hold {held.quantity:g} shares of {symbol} "
               f"({wt:.1f}% of your portfolio; sector: {sector}).")
    else:
        fit = (f"You don't currently hold {symbol}. Sector: {sector}. "
               "Adding it would change your allocation and concentration.")
    learn = [{"slug": c.slug, "title": c.title}
             for c in cards_for_event("metric_view", metric="pe")]
    with session() as conn:
        price = latest_close(conn, symbol)
        news = symbol_news(conn, symbol, limit=5)
    return {
        "symbol": symbol,
        "what_this_is": f"{symbol} is a listed security (sector: {sector}).",
        "fit": fit,
        "price": price,
        "news": news,
        "held": held is not None,
        "learn": learn,
        "disclaimer": "Not SEBI-registered investment advice.",
    }


def main() -> None:
    import os

    import uvicorn

    if os.environ.get("MM_SCHEDULER", "").lower() in {"1", "true", "yes", "on"}:
        from app.scheduler import build_scheduler

        build_scheduler().start()

    uvicorn.run(app, host=settings.api_host, port=settings.api_port)


if __name__ == "__main__":
    main()
