"""Plan — a risk questionnaire that maps to a PUBLIC model allocation, plus a
gap view against the owner's visible holdings.

Hard boundary: this is educational decision-support, NOT personalized advice.
It never outputs "buy these specific securities." It shows well-known,
risk-based *asset-class* model allocations (common textbook frameworks) and how
the owner's current equity exposure differs. Every number is computed in code;
the LLM is not involved. The owner decides what, if anything, to do, and the
output always points them to a SEBI-registered adviser for personal advice.
"""
from __future__ import annotations

from app.analytics.allocation import allocation
from app.models import Holding

DISCLAIMER = (
    "Educational decision-support, not personalized or SEBI-registered advice. "
    "Model allocations are common public frameworks, not a recommendation for "
    "you. For personal advice consult a SEBI-registered investment adviser."
)

# A few-question risk profiler. Each option carries a score; the total maps to a
# profile. Questions/options are generic and deterministic.
QUESTIONNAIRE = [
    {
        "id": "horizon",
        "text": "When will you need most of this money?",
        "options": [
            {"label": "Within 3 years", "score": 0},
            {"label": "3 to 7 years", "score": 1},
            {"label": "More than 7 years", "score": 2},
        ],
    },
    {
        "id": "drawdown",
        "text": "If this fell 20% in a year, you would most likely:",
        "options": [
            {"label": "Sell to stop the loss", "score": 0},
            {"label": "Hold and wait", "score": 1},
            {"label": "Invest more at lower prices", "score": 2},
        ],
    },
    {
        "id": "stability",
        "text": "How important is it that the value stays stable year to year?",
        "options": [
            {"label": "Very important", "score": 0},
            {"label": "Somewhat", "score": 1},
            {"label": "Not important — I want growth", "score": 2},
        ],
    },
]

MAX_SCORE = sum(max(o["score"] for o in q["options"]) for q in QUESTIONNAIRE)  # 6

# Public, illustrative risk-based model allocations (asset-class level). These
# are common frameworks, documented as such — not personalized and not a
# security-level recommendation. equity_sector_cap = a diversification guideline
# for the equity sleeve.
MODELS: dict[str, dict] = {
    "conservative": {
        "equity": 30, "debt": 60, "gold": 10, "equity_sector_cap": 25,
        "label": "Conservative",
        "basis": "Common capital-preservation framework (shorter horizon / low "
                 "risk tolerance). Illustrative, not advice.",
    },
    "balanced": {
        "equity": 60, "debt": 30, "gold": 10, "equity_sector_cap": 25,
        "label": "Balanced",
        "basis": "Common balanced framework (medium horizon / moderate risk "
                 "tolerance). Illustrative, not advice.",
    },
    "aggressive": {
        "equity": 80, "debt": 10, "gold": 10, "equity_sector_cap": 30,
        "label": "Aggressive",
        "basis": "Common growth framework (long horizon / high risk tolerance). "
                 "Illustrative, not advice.",
    },
}


def profile_for(total_score: int) -> str:
    """Map a questionnaire total (0..MAX_SCORE) to a profile key."""
    pct = total_score / MAX_SCORE if MAX_SCORE else 0
    if pct <= 1 / 3:
        return "conservative"
    if pct <= 2 / 3:
        return "balanced"
    return "aggressive"


def _visible_equity_pct(holdings: list[Holding]) -> float:
    """Share of visible holdings that are equity. The app only sees equities
    (from the broker), so this is ~100% whenever there are holdings."""
    return 100.0 if holdings else 0.0


def evaluate(answers: list[int], holdings: list[Holding]) -> dict:
    """Score the answers, pick a model, and compute the gap vs visible holdings.

    answers: list of chosen option scores (one per question).
    """
    total = sum(int(a) for a in answers)
    total = max(0, min(total, MAX_SCORE))
    profile = profile_for(total)
    model = MODELS[profile]

    cur_equity = _visible_equity_pct(holdings)
    asset_gap = [
        {"asset": "Equity", "current": cur_equity, "target": float(model["equity"]),
         "gap": round(cur_equity - model["equity"], 1)},
        {"asset": "Debt", "current": 0.0, "target": float(model["debt"]),
         "gap": round(0.0 - model["debt"], 1)},
        {"asset": "Gold", "current": 0.0, "target": float(model["gold"]),
         "gap": round(0.0 - model["gold"], 1)},
    ]

    sectors = allocation(holdings, "sector")
    cap = model["equity_sector_cap"]
    sector_flags = [
        f"{name} is {wt:.1f}% of your equity, above the model's {cap:.0f}% "
        f"per-sector guideline."
        for name, wt in sectors.items() if wt > cap
    ]

    return {
        "profile": profile,
        "score": total,
        "max_score": MAX_SCORE,
        "model": model,
        "visible_equity_pct": cur_equity,
        "asset_gap": asset_gap,
        "equity_sectors": sectors,
        "sector_flags": sector_flags,
        "note": "This app only sees your equity holdings; add debt/gold data for "
                "a full-portfolio view.",
        "disclaimer": DISCLAIMER,
    }
