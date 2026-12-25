"""Grounded plain-English explanations of the X-ray and Plan.

The LLM is given ONLY the already-computed numbers and must explain them — it
never does arithmetic, never recommends buying/selling, and gives no price
targets (enforced by the system prompt). If no LLM is configured/reachable, a
deterministic template built from the SAME numbers is returned, so the feature
works offline and is always grounded. The inputs here are our own computed
numbers (symbol names are character-restricted), so they are trusted; crawled
free text would be wrapped with the injection guard before ever reaching a model.
"""
from __future__ import annotations

from app.llm import get_llm

DISCLAIMER = "Educational only, not SEBI-registered advice."

SYSTEM = (
    "You are a careful investing tutor for one retail investor in India. You are "
    "given already-computed numbers about their portfolio. RULES: explain only; "
    "do NOT do any arithmetic and do NOT introduce any number that is not in the "
    "facts; do NOT tell them to buy, sell, or hold any security; give no price "
    "targets or predictions. Write 3-5 short, plain-English sentences, then end "
    "with exactly: " + DISCLAIMER
)


def _run(user: str, fallback: str, *, provider: str | None = None) -> dict:
    """Try the LLM; on any failure return the grounded template."""
    try:
        res = get_llm(provider).generate(SYSTEM, user, max_tokens=400)
        text = (res.text or "").strip()
        if not text:
            raise ValueError("empty LLM response")
        return {"mode": "llm", "model": res.model, "text": text}
    except Exception as e:  # noqa: BLE001 — any provider/credential failure -> template
        return {"mode": "template", "model": None, "text": fallback, "fallback_reason": str(e)}


# ---------------- X-ray ----------------

def _xray_facts(x: dict) -> str:
    c = x.get("concentration") or {}
    lines = [f"- diversification score: {x.get('score')}/100 (grade {x.get('grade')})"]
    if c:
        lines += [
            f"- top holding: {c['top_holding']['name']} at {c['top_holding']['weight']}%",
            f"- top sector: {c['top_sector']['name']} at {c['top_sector']['weight']}%",
            f"- effective holdings: {c['effective_stocks']} of {c['num_stocks']} names",
            f"- sectors represented: {c['num_sectors']}",
        ]
    for f in x.get("flags", []):
        lines.append(f"- flag: {f['text']}")
    return "\n".join(lines)


def _xray_template(x: dict) -> str:
    c = x.get("concentration") or {}
    if not c:
        return "There are no holdings to analyse yet. " + DISCLAIMER
    parts = [
        f"Your portfolio scores {x['score']}/100 for diversification (grade {x['grade']}).",
        f"The largest position is {c['top_holding']['name']} at {c['top_holding']['weight']}% "
        f"and the heaviest sector is {c['top_sector']['name']} at {c['top_sector']['weight']}%.",
        f"That works out to about {c['effective_stocks']} equally-weighted names across "
        f"{c['num_sectors']} sectors.",
    ]
    flags = [f["text"] for f in x.get("flags", [])]
    if flags:
        parts.append("Watch-outs: " + " ".join(flags))
    parts.append(DISCLAIMER)
    return " ".join(parts)


def explain_xray(x: dict, *, provider: str | None = None) -> dict:
    user = ("Facts about the portfolio's concentration:\n" + _xray_facts(x) +
            "\n\nExplain, in plain English, how diversified this is and what the "
            "flags mean. Use only the numbers above.")
    return _run(user, _xray_template(x), provider=provider)


# ---------------- Plan ----------------

def _plan_facts(p: dict) -> str:
    m = p["model"]
    lines = [
        f"- risk profile: {m['label']} (score {p['score']}/{p['max_score']})",
        f"- model allocation: {m['equity']}% equity, {m['debt']}% debt, {m['gold']}% gold",
    ]
    for g in p.get("asset_gap", []):
        lines.append(f"- {g['asset']}: you {g['current']}% vs model {g['target']}% (gap {g['gap']}%)")
    for f in p.get("sector_flags", []):
        lines.append(f"- flag: {f}")
    return "\n".join(lines)


def _plan_template(p: dict) -> str:
    m = p["model"]
    eq = next((g for g in p["asset_gap"] if g["asset"] == "Equity"), None)
    parts = [
        f"Your answers map to a {m['label']} risk profile.",
        f"A common {m['label'].lower()} model holds about {m['equity']}% equity, "
        f"{m['debt']}% debt and {m['gold']}% gold.",
    ]
    if eq:
        direction = "above" if eq["gap"] > 0 else "below" if eq["gap"] < 0 else "in line with"
        parts.append(
            f"Your visible holdings are {eq['current']:g}% equity, which is {abs(eq['gap']):g}% "
            f"{direction} that model's equity weight, with no debt or gold visible here.")
    if p.get("sector_flags"):
        parts.append("Within equity: " + " ".join(p["sector_flags"]))
    parts.append("This is a public model framework, not a recommendation for you. " + DISCLAIMER)
    return " ".join(parts)


def explain_plan(p: dict, *, provider: str | None = None) -> dict:
    user = ("Facts about a public model allocation and the user's gap to it:\n" +
            _plan_facts(p) + "\n\nExplain, in plain English, what the model profile "
            "means and how their current mix differs. Do not recommend specific "
            "securities. Use only the numbers above.")
    return _run(user, _plan_template(p), provider=provider)
