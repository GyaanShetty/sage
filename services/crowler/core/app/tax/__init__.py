"""Capital-gains tax view for listed Indian equity — deterministic.

FIFO lot matching: sells are matched against the oldest open buy lots. Each
matched chunk is LTCG if held > 365 days, else STCG. Remaining open lots are
the current holding, whose unrealised gain is split the same way as of today.

Rates are NOT hardcoded into the classification; the caller supplies current
rates (they change in budgets). Tax-loss harvesting candidates are open lots
sitting at an unrealised loss.
"""
from __future__ import annotations

from collections import defaultdict, deque
from dataclasses import dataclass
from datetime import date

from app.models import Transaction

LTCG_DAYS = 365  # listed equity long-term threshold (verify each budget)


@dataclass
class RealisedGain:
    symbol: str
    qty: float
    buy_date: date
    sell_date: date
    buy_price: float
    sell_price: float
    term: str          # "LTCG" | "STCG"

    @property
    def gain(self) -> float:
        return round(self.qty * (self.sell_price - self.buy_price), 2)


@dataclass
class OpenLot:
    symbol: str
    qty: float
    buy_date: date
    buy_price: float


def _is_long_term(buy: date, sell: date) -> bool:
    return (sell - buy).days > LTCG_DAYS


def match_fifo(txns: list[Transaction]) -> tuple[list[RealisedGain], list[OpenLot]]:
    """Return (realised gains, remaining open lots) across all symbols."""
    by_symbol: dict[str, list[Transaction]] = defaultdict(list)
    for t in txns:
        by_symbol[t.symbol.upper()].append(t)

    realised: list[RealisedGain] = []
    open_lots: list[OpenLot] = []

    for symbol, ts in by_symbol.items():
        ts = sorted(ts, key=lambda x: x.trade_date)
        lots: deque[list] = deque()  # each: [qty, buy_date, buy_price]
        for t in ts:
            if t.type == "buy":
                lots.append([t.quantity, t.trade_date, t.price])
            else:  # sell, match FIFO
                remaining = t.quantity
                while remaining > 1e-9 and lots:
                    lot = lots[0]
                    take = min(remaining, lot[0])
                    realised.append(RealisedGain(
                        symbol=symbol, qty=take, buy_date=lot[1],
                        sell_date=t.trade_date, buy_price=lot[2],
                        sell_price=t.price,
                        term="LTCG" if _is_long_term(lot[1], t.trade_date) else "STCG",
                    ))
                    lot[0] -= take
                    remaining -= take
                    if lot[0] <= 1e-9:
                        lots.popleft()
        for lot in lots:
            open_lots.append(OpenLot(symbol, lot[0], lot[1], lot[2]))
    return realised, open_lots


def realised_summary(realised: list[RealisedGain]) -> dict:
    out = {"STCG": 0.0, "LTCG": 0.0}
    for r in realised:
        out[r.term] += r.gain
    return {k: round(v, 2) for k, v in out.items()}


def unrealised_view(open_lots: list[OpenLot], prices: dict[str, float],
                    today: date | None = None) -> dict:
    """Split unrealised gains into would-be LTCG/STCG and list loss-harvest
    candidates. `prices` maps symbol -> current price."""
    today = today or date.today()
    split = {"STCG": 0.0, "LTCG": 0.0}
    harvest: list[dict] = []
    for lot in open_lots:
        px = prices.get(lot.symbol)
        if px is None:
            continue
        gain = lot.qty * (px - lot.buy_price)
        term = "LTCG" if _is_long_term(lot.buy_date, today) else "STCG"
        split[term] += gain
        if gain < 0:
            harvest.append({
                "symbol": lot.symbol, "qty": lot.qty,
                "buy_date": lot.buy_date.isoformat(),
                "unrealised_loss": round(gain, 2), "term": term,
            })
    return {
        "unrealised_split": {k: round(v, 2) for k, v in split.items()},
        "loss_harvest_candidates": sorted(harvest, key=lambda h: h["unrealised_loss"]),
    }


def estimate_tax(realised: dict, stcg_rate: float, ltcg_rate: float,
                 ltcg_exemption: float = 125000.0) -> dict:
    """Apply caller-supplied current rates. Defaults are placeholders to be
    verified against the prevailing budget."""
    stcg = max(0.0, realised.get("STCG", 0.0))
    ltcg = max(0.0, realised.get("LTCG", 0.0) - ltcg_exemption)
    return {
        "stcg_tax": round(stcg * stcg_rate, 2),
        "ltcg_tax": round(ltcg * ltcg_rate, 2),
        "assumptions": (f"STCG {stcg_rate:.0%}, LTCG {ltcg_rate:.1%} above "
                        f"Rs {ltcg_exemption:,.0f} exemption. Verify current rates."),
    }
