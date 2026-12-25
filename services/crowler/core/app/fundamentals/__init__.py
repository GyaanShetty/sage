"""Fundamentals ingestion + ratio computation.

Data-source decision (from the pre-work): rather than scrape a site whose terms
are unclear, we ingest the raw per-share / financial inputs and COMPUTE every
ratio ourselves. Inputs come from:
  (a) a CSV you drop in (your own data, or figures you read off a filing), or
  (b) later, a filings parser.
Only inputs are stored (eps, book_value, net_profit, equity, ...). Ratios like
P/E, P/B, ROE are computed on demand — never stored as someone else's number,
and never computed by the LLM.

CSV format (header row required):
  symbol,period,metric,value
  INFY,FY2024,eps,63.4
  INFY,FY2024,book_value,330.0
"""
from __future__ import annotations

import csv
import io

from app.analytics.ratios import debt_to_equity, pb, pe, roe
from app.db import utc_now

ALLOWED_METRICS = {
    "eps", "book_value", "net_profit", "shareholders_equity",
    "revenue", "ebit", "capital_employed", "total_debt",
}


def parse_fundamentals_csv(text: str) -> list[dict]:
    rows: list[dict] = []
    reader = csv.DictReader(io.StringIO(text))
    for r in reader:
        metric = (r.get("metric") or "").strip().lower()
        symbol = (r.get("symbol") or "").strip().upper()
        period = (r.get("period") or "").strip()
        if not symbol or not period or metric not in ALLOWED_METRICS:
            continue
        try:
            value = float(r["value"])
        except (KeyError, ValueError, TypeError):
            continue
        rows.append({"symbol": symbol, "period": period,
                     "metric": metric, "value": value})
    return rows


def store_fundamentals(conn, rows: list[dict], source: str = "manual_csv") -> int:
    now = utc_now()
    for r in rows:
        conn.execute(
            """
            INSERT INTO fundamentals (symbol, period, metric, value, source, fetched_at)
            VALUES (?,?,?,?,?,?)
            ON CONFLICT(symbol, period, metric) DO UPDATE SET
                value=excluded.value, source=excluded.source,
                fetched_at=excluded.fetched_at
            """,
            (r["symbol"], r["period"], r["metric"], r["value"], source, now),
        )
    conn.commit()
    return len(rows)


def latest_inputs(conn, symbol: str) -> dict[str, float]:
    """Most recent value for each metric of a symbol (by period string desc)."""
    rows = conn.execute(
        "SELECT metric, value, period FROM fundamentals WHERE symbol=? "
        "ORDER BY period DESC", (symbol.upper(),)).fetchall()
    out: dict[str, float] = {}
    for r in rows:
        out.setdefault(r["metric"], r["value"])
    return out


def compute_ratios(conn, symbol: str, price: float | None) -> dict:
    """Compute ratios from stored inputs + a current price. Missing inputs
    yield None rather than a guess."""
    f = latest_inputs(conn, symbol)
    eps = f.get("eps")
    bv = f.get("book_value")
    return {
        "symbol": symbol.upper(),
        "inputs": f,
        "pe": pe(price, eps) if (price and eps) else None,
        "pb": pb(price, bv) if (price and bv) else None,
        "roe": roe(f["net_profit"], f["shareholders_equity"])
        if f.get("net_profit") and f.get("shareholders_equity") else None,
        "debt_to_equity": debt_to_equity(f["total_debt"], f["shareholders_equity"])
        if f.get("total_debt") and f.get("shareholders_equity") else None,
    }
