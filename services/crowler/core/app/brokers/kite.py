"""Zerodha Kite Connect adapter — READ-ONLY.

Only holdings and the tradebook (transactions) are read. No order endpoints are
imported or called. The access token is read from the OS keychain, never from a
file or environment in plaintext at rest.

Auth model (M1): you obtain a Kite access token out of band (daily login flow)
and store it with:

    import keyring
    keyring.set_password("market-mentor", "kite_access_token", "<token>")
    keyring.set_password("market-mentor", "kite_api_key", "<api_key>")

On the free Kite tier this still returns holdings and the tradebook. Historical
candles require the paid tier and are intentionally not used in M1 (price
history comes from the free NSE bhavcopy crawler instead).
"""
from __future__ import annotations

from datetime import date, datetime
from typing import Any

import httpx

from app.brokers.base import BrokerAdapter
from app.models import Holding, Transaction

KITE_BASE = "https://api.kite.trade"
KEYRING_SERVICE = "market-mentor"


def _secret(key: str) -> str:
    import keyring

    val = keyring.get_password(KEYRING_SERVICE, key)
    if not val:
        raise RuntimeError(
            f"Missing keychain secret '{key}'. Store it with "
            f"keyring.set_password('{KEYRING_SERVICE}', '{key}', ...)."
        )
    return val


class KiteAdapter(BrokerAdapter):
    name = "kite"

    def __init__(self) -> None:
        self._api_key = _secret("kite_api_key")
        self._token = _secret("kite_access_token")

    def _headers(self) -> dict[str, str]:
        return {
            "X-Kite-Version": "3",
            "Authorization": f"token {self._api_key}:{self._token}",
        }

    def _get(self, path: str) -> Any:
        with httpx.Client(timeout=15.0) as client:
            resp = client.get(KITE_BASE + path, headers=self._headers())
            resp.raise_for_status()
            return resp.json()["data"]

    def fetch_holdings(self) -> list[Holding]:
        today = date.today().isoformat()
        out: list[Holding] = []
        for h in self._get("/portfolio/holdings"):
            out.append(
                Holding(
                    symbol=h["tradingsymbol"],
                    exchange=h.get("exchange", "NSE"),
                    isin=h.get("isin"),
                    quantity=float(h["quantity"]),
                    avg_cost=float(h["average_price"]),
                    last_price=float(h.get("last_price") or 0) or None,
                    as_of=today,
                    source="kite",
                )
            )
        return out

    def fetch_transactions(self) -> list[Transaction]:
        """Derived from Kite holdings is not enough; a full tradebook needs the
        historical trades report. M1 ingests broker-exported tradebook rows via
        the API when available; when the account exposes none, returns []."""
        out: list[Transaction] = []
        try:
            trades = self._get("/portfolio/trades")
        except httpx.HTTPError:
            return out
        for t in trades:
            ttype = "buy" if str(t.get("transaction_type", "")).upper() == "BUY" else "sell"
            ts = t.get("fill_timestamp") or t.get("order_timestamp") or ""
            try:
                td = datetime.fromisoformat(ts).date()
            except ValueError:
                td = date.today()
            out.append(
                Transaction(
                    symbol=t["tradingsymbol"],
                    exchange=t.get("exchange", "NSE"),
                    type=ttype,
                    quantity=float(t["quantity"]),
                    price=float(t["average_price"]),
                    trade_date=td,
                    source="kite",
                )
            )
        return out
