"""Bundled curriculum: concept cards from basics to advanced.

Each card has a plain explanation, a worked-calculation template (filled with
the user's real numbers at display time), a 3-question check, and a trigger
rule that surfaces it from real events. Content is intentionally neutral and
educational — no buy/sell calls, no price targets.
"""
from __future__ import annotations

from dataclasses import dataclass, field


@dataclass
class ConceptCard:
    slug: str
    title: str
    curriculum_node: str
    body_md: str
    # trigger: {"event": "results"|"big_move"|"metric_view"|"always", ...}
    trigger_rule: dict
    quiz: list[dict] = field(default_factory=list)  # [{q, options, answer_idx}]


CURRICULUM: list[ConceptCard] = [
    ConceptCard(
        slug="pe-ratio",
        title="Price-to-Earnings (P/E)",
        curriculum_node="valuation/pe",
        body_md=(
            "**P/E** compares a share's price to its earnings per share (EPS). "
            "P/E = Price ÷ EPS. A P/E of 25 means you pay ₹25 for every ₹1 of "
            "annual earnings. High P/E can mean rich expectations (or an "
            "expensive stock); low P/E can mean value (or trouble). Compare "
            "within a sector, never across unrelated ones."
        ),
        trigger_rule={"event": "metric_view", "metric": "pe"},
        quiz=[
            {"q": "If price is ₹1500 and EPS is ₹60, the P/E is:",
             "options": ["25", "40", "9"], "answer_idx": 0},
            {"q": "A higher P/E always means a better company.",
             "options": ["True", "False"], "answer_idx": 1},
            {"q": "P/E is most meaningful when compared:",
             "options": ["Across any two stocks", "Within the same sector",
                         "Against the index only"], "answer_idx": 1},
        ],
    ),
    ConceptCard(
        slug="reading-results",
        title="How to read a results release",
        curriculum_node="fundamentals/results",
        body_md=(
            "A quarterly result has three things worth your attention: "
            "**revenue** (is the business growing?), **margins** (is it keeping "
            "more of each rupee?), and **guidance** (what management expects "
            "next). A price drop on results day often reflects guidance, not "
            "the quarter just reported."
        ),
        trigger_rule={"event": "results"},
        quiz=[
            {"q": "A stock falls on results day despite good revenue. The most "
                  "likely cause is:",
             "options": ["Weak guidance", "Higher revenue", "A stock split"],
             "answer_idx": 0},
            {"q": "Operating margin measures:",
             "options": ["Revenue growth", "Profit kept per rupee of sales",
                         "Dividend yield"], "answer_idx": 1},
            {"q": "Guidance refers to:",
             "options": ["Past results", "Management's forward expectations",
                         "Analyst ratings"], "answer_idx": 1},
        ],
    ),
    ConceptCard(
        slug="diversification",
        title="Concentration & diversification",
        curriculum_node="risk/diversification",
        body_md=(
            "Holding too much of one stock or sector raises your risk without "
            "necessarily raising expected return. If one sector is a large "
            "share of your portfolio, a shock there hits you hard. "
            "Diversification spreads that risk."
        ),
        trigger_rule={"event": "drift"},
        quiz=[
            {"q": "Being 40% in one sector mainly increases your:",
             "options": ["Expected return", "Concentration risk", "Dividend"],
             "answer_idx": 1},
            {"q": "Diversification aims to:",
             "options": ["Guarantee profit", "Reduce risk for a given return",
                         "Beat the index always"], "answer_idx": 1},
            {"q": "Two stocks in the same sector are usually:",
             "options": ["Uncorrelated", "Positively correlated",
                         "Negatively correlated"], "answer_idx": 1},
        ],
    ),
    ConceptCard(
        slug="ltcg-stcg",
        title="Capital gains tax: LTCG vs STCG (equity)",
        curriculum_node="tax/capital-gains",
        body_md=(
            "For listed Indian equity, gains on shares held **> 12 months** are "
            "**long-term (LTCG)**; **≤ 12 months** are **short-term (STCG)**. "
            "The two are taxed at different rates, and LTCG has an annual "
            "exemption. Holding period is measured per lot from the buy date. "
            "(Rates change in budgets — verify current rates before filing.)"
        ),
        trigger_rule={"event": "metric_view", "metric": "tax"},
        quiz=[
            {"q": "Equity held 14 months, then sold at a gain, is taxed as:",
             "options": ["STCG", "LTCG", "Tax-free"], "answer_idx": 1},
            {"q": "The long-term threshold for listed equity is:",
             "options": ["6 months", "12 months", "36 months"], "answer_idx": 1},
            {"q": "Holding period is counted from:",
             "options": ["The sell date", "The buy date of that lot",
                         "1 April"], "answer_idx": 1},
        ],
    ),
]

BY_SLUG = {c.slug: c for c in CURRICULUM}


def cards_for_event(event: str, **ctx) -> list[ConceptCard]:
    """Return concept cards whose trigger matches an event (e.g. 'results')."""
    out = []
    for c in CURRICULUM:
        rule = c.trigger_rule
        if rule.get("event") in (event, "always"):
            if "metric" in rule and ctx.get("metric") and rule["metric"] != ctx["metric"]:
                continue
            out.append(c)
    return out
