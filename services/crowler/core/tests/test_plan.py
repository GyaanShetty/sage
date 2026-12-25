"""Tests for the Plan module (risk profiler + model allocation + gap)."""
from __future__ import annotations

from app.models import Holding
from app.plan import MAX_SCORE, MODELS, evaluate, profile_for


def _h(symbol, qty, price):
    return Holding(symbol=symbol, quantity=qty, avg_cost=price, last_price=price,
                   as_of="2026-12-21", source="test")


def test_profile_for_buckets():
    assert profile_for(0) == "conservative"
    assert profile_for(MAX_SCORE) == "aggressive"
    assert profile_for(MAX_SCORE // 2) == "balanced"


def test_models_sum_to_100():
    for m in MODELS.values():
        assert m["equity"] + m["debt"] + m["gold"] == 100


def test_evaluate_aggressive_gap_and_sector_flag():
    # Max answers -> aggressive; all-IT equity book -> sector flag.
    holdings = [_h("INFY", 10, 100), _h("TCS", 10, 100)]  # 100% IT
    out = evaluate([2, 2, 2], holdings)
    assert out["profile"] == "aggressive"
    assert out["score"] == MAX_SCORE
    assert out["visible_equity_pct"] == 100.0
    equity_gap = next(a for a in out["asset_gap"] if a["asset"] == "Equity")
    assert equity_gap["target"] == 80.0 and equity_gap["gap"] == 20.0  # 100 - 80
    # IT is 100% of equity, above the aggressive 30% cap.
    assert any("IT is 100.0%" in f for f in out["sector_flags"])


def test_evaluate_conservative_profile():
    out = evaluate([0, 0, 0], [_h("INFY", 10, 100)])
    assert out["profile"] == "conservative"
    debt_gap = next(a for a in out["asset_gap"] if a["asset"] == "Debt")
    assert debt_gap["target"] == 60.0 and debt_gap["gap"] == -60.0


def test_evaluate_clamps_and_empty_holdings():
    out = evaluate([5, 5, 5], [])  # over-max scores clamp to MAX_SCORE
    assert out["score"] == MAX_SCORE
    assert out["visible_equity_pct"] == 0.0
    assert out["equity_sectors"] == {}
    assert out["sector_flags"] == []
