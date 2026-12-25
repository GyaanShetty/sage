"""Tests for grounded explanations (template fallback + LLM path + grounding)."""
from __future__ import annotations

import app.explain as explain
from app.explain import DISCLAIMER, explain_plan, explain_xray

XRAY = {
    "score": 94, "grade": "A",
    "concentration": {
        "hhi_stock": 0.21, "hhi_sector": 0.34,
        "effective_stocks": 4.74, "effective_sectors": 2.94,
        "num_stocks": 5, "num_sectors": 4,
        "top_holding": {"name": "INFY", "weight": 26.8},
        "top_sector": {"name": "IT", "weight": 51.0},
    },
    "flags": [{"level": "warn", "text": "IT is 51.0% of the book.", "basis": "heuristic"}],
}

PLAN = {
    "profile": "balanced", "score": 4, "max_score": 6,
    "model": {"equity": 60, "debt": 30, "gold": 10, "equity_sector_cap": 25,
              "label": "Balanced", "basis": "..."},
    "visible_equity_pct": 100.0,
    "asset_gap": [
        {"asset": "Equity", "current": 100.0, "target": 60.0, "gap": 40.0},
        {"asset": "Debt", "current": 0.0, "target": 30.0, "gap": -30.0},
        {"asset": "Gold", "current": 0.0, "target": 10.0, "gap": -10.0},
    ],
    "equity_sectors": {"IT": 51.0}, "sector_flags": ["IT is 51.0% of your equity."],
}


def _force_llm_failure(monkeypatch):
    def boom(provider=None):
        raise RuntimeError("no api key")
    monkeypatch.setattr(explain, "get_llm", boom)


def test_xray_template_fallback_is_grounded(monkeypatch):
    _force_llm_failure(monkeypatch)
    out = explain_xray(XRAY)
    assert out["mode"] == "template"
    # Only real numbers from the facts appear, plus the disclaimer.
    assert "94/100" in out["text"] and "INFY" in out["text"] and "IT" in out["text"]
    assert out["text"].endswith(DISCLAIMER)


def test_plan_template_fallback_is_grounded(monkeypatch):
    _force_llm_failure(monkeypatch)
    out = explain_plan(PLAN)
    assert out["mode"] == "template"
    assert "Balanced" in out["text"] and "60%" in out["text"] and "40%" in out["text"]
    assert out["text"].endswith(DISCLAIMER)


def test_llm_path_used_when_provider_succeeds(monkeypatch):
    class Stub:
        def generate(self, system, user, *, max_tokens=400):
            class R: text = "A tidy explanation."; model = "stub-model"
            return R()
    monkeypatch.setattr(explain, "get_llm", lambda provider=None: Stub())
    out = explain_xray(XRAY)
    assert out["mode"] == "llm" and out["model"] == "stub-model"
    assert out["text"] == "A tidy explanation."


def test_empty_xray_template():
    out = explain_xray({"score": 0, "grade": "E", "concentration": {}, "flags": []})
    # No LLM key in CI -> template; either way must be grounded + disclaimed.
    assert DISCLAIMER in out["text"]
