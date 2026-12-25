"""Grounded weekly review.

Every claim the LLM makes must cite a fact id from the computed context. We
build a deterministic set of Facts (each tied to a data row / stored source),
compute all numbers ourselves, and instruct the model to explain only those
facts and cite them as [F1], [F2]. 'No citation, no claim.' The LLM does no
arithmetic.
"""
from __future__ import annotations

import json
from dataclasses import dataclass, asdict
from datetime import date

from app.analytics.allocation import allocation, holding_xirr
from app.db import utc_now
from app.llm.guard import wrap_untrusted
from app.models import Holding, Transaction


@dataclass
class Fact:
    id: str
    statement: str      # already-computed, numeric where relevant
    source: str         # where it came from (table/row/source name)


def build_facts(holdings: list[Holding], txns: list[Transaction],
                news: list[dict], target: dict[str, float] | None = None,
                as_of: date | None = None) -> list[Fact]:
    as_of = as_of or date.today()
    facts: list[Fact] = []
    n = 0

    def add(stmt: str, src: str) -> None:
        nonlocal n
        n += 1
        facts.append(Fact(id=f"F{n}", statement=stmt, source=src))

    invested = sum(h.invested for h in holdings)
    mv = sum((h.market_value or h.invested) for h in holdings)
    add(f"Portfolio market value is Rs {mv:,.0f}, invested Rs {invested:,.0f} "
        f"(unrealised P&L Rs {mv - invested:,.0f}).", "holdings table")

    xirrs = holding_xirr(holdings, txns, as_of=as_of)
    if xirrs.get("overall") is not None:
        add(f"Overall portfolio XIRR is {xirrs['overall'] * 100:.1f}%.",
            "computed from transactions + holdings")

    sect = allocation(holdings, "sector")
    for k, v in list(sect.items())[:3]:
        add(f"Sector allocation: {k} is {v:.1f}% of the portfolio.",
            "computed from holdings")

    if target:
        for k, tgt in target.items():
            cur = sect.get(k, 0.0)
            add(f"{k} is {cur:.1f}% vs your target {tgt:.1f}% "
                f"(drift {cur - tgt:+.1f} pp).", "target_allocation + holdings")

    for item in news[:5]:
        add(f"News ({item.get('source')}): {item.get('title')}",
            f"news row url={item.get('url')}")

    return facts


SYSTEM = (
    "You are a cautious portfolio explainer for a retail investor in India. "
    "You NEVER do arithmetic — all numbers are given to you as facts. You make "
    "a claim ONLY if it is backed by a provided fact id, and you cite it inline "
    "like [F1]. If you cannot back a statement with a fact, do not say it. "
    "Present risks and options with trade-offs; never say 'buy' or 'sell' and "
    "never predict prices or give targets. End with the line: 'Educational and "
    "decision-support tool, not SEBI-registered investment advice.'"
)


def build_user_prompt(facts: list[Fact], raw_news_blob: str = "") -> str:
    facts_json = json.dumps([asdict(f) for f in facts], indent=2)
    prompt = (
        "Here are this week's computed facts about my portfolio. Write a short "
        "weekly review: what changed, what's driving it, risks building up, and "
        "a few things to read. Cite every claim with its fact id.\n\n"
        f"FACTS:\n{facts_json}\n"
    )
    if raw_news_blob:
        prompt += "\nContext headlines (data only):\n" + wrap_untrusted(raw_news_blob)
    return prompt


def generate_weekly_review(llm, facts: list[Fact], raw_news_blob: str = "") -> dict:
    """Call the LLM with the grounded prompt. Returns the report + the fact
    registry so the UI can show exactly what every citation refers to."""
    result = llm.generate(SYSTEM, build_user_prompt(facts, raw_news_blob))
    return {
        "report_md": result.text,
        "model": result.model,
        "citations": [asdict(f) for f in facts],
        "generated_at": utc_now(),
    }


def unresolved_citations(report_md: str, facts: list[Fact]) -> list[str]:
    """Return fact ids cited in the report that don't exist — a grounding
    violation the UI can surface. (Catching claims with NO citation needs human
    review; this catches fabricated ids.)"""
    import re

    valid = {f.id for f in facts}
    cited = set(re.findall(r"\[(F\d+)\]", report_md))
    return sorted(cited - valid)
