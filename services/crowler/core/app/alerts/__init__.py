"""Deterministic alert generation. No LLM, no predictions — just facts."""
from __future__ import annotations

import statistics
from datetime import date

from app.db import utc_now


def big_move_alerts(prices_by_symbol: dict[str, list[tuple[date, float]]],
                    sigma: float = 2.0, min_days: int = 20) -> list[dict]:
    """Flag the latest daily move if it exceeds `sigma` std-devs of the symbol's
    daily-return history. `prices_by_symbol` maps symbol -> [(date, close)]."""
    out: list[dict] = []
    for symbol, series in prices_by_symbol.items():
        series = sorted(series, key=lambda x: x[0])
        if len(series) < min_days + 1:
            continue
        closes = [c for _, c in series]
        rets = [(closes[i] / closes[i - 1] - 1.0) for i in range(1, len(closes))]
        hist, latest = rets[:-1], rets[-1]
        sd = statistics.pstdev(hist)
        if sd == 0:
            continue
        z = latest / sd
        if abs(z) >= sigma:
            d = series[-1][0]
            out.append({
                "kind": "big_move",
                "symbol": symbol,
                "severity": "warning",
                "message": (f"{symbol} moved {latest * 100:+.1f}% on {d.isoformat()} "
                            f"({z:+.1f}σ vs its own history)."),
                "dedup_key": f"big_move:{symbol}:{d.isoformat()}",
            })
    return out


def filing_alerts(filings: list[dict], holding_symbols: set[str]) -> list[dict]:
    """Alert on filings for symbols the user actually holds."""
    out: list[dict] = []
    for f in filings:
        sym = (f.get("symbol") or "").upper()
        if sym and sym in holding_symbols:
            out.append({
                "kind": "filing",
                "symbol": sym,
                "severity": "info",
                "message": f"New {f.get('kind', 'filing')} for {sym}: {f.get('title')}",
                "dedup_key": f"filing:{f.get('url')}",
            })
    return out


def drift_alerts(current: dict[str, float], target: dict[str, float],
                 threshold_pp: float = 5.0) -> list[dict]:
    """Alert when an allocation bucket drifts past `threshold_pp` percentage
    points from its user-defined target."""
    out: list[dict] = []
    for key, tgt in target.items():
        cur = current.get(key, 0.0)
        drift = cur - tgt
        if abs(drift) >= threshold_pp:
            out.append({
                "kind": "drift",
                "symbol": None,
                "severity": "warning",
                "message": (f"{key} is {cur:.1f}% vs target {tgt:.1f}% "
                            f"({drift:+.1f} pp)."),
                "dedup_key": f"drift:{key}:{round(cur)}",
            })
    return out


def store_alerts(conn, alerts: list[dict]) -> int:
    now = utc_now()
    stored = 0
    for a in alerts:
        cur = conn.execute(
            """
            INSERT INTO alerts (kind, symbol, message, severity, created_at, dedup_key)
            VALUES (?,?,?,?,?,?)
            ON CONFLICT(dedup_key) DO NOTHING
            """,
            (a["kind"], a.get("symbol"), a["message"],
             a.get("severity", "info"), now, a["dedup_key"]),
        )
        stored += cur.rowcount
    conn.commit()
    return stored
