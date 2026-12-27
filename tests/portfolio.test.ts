import test from "node:test";
import assert from "node:assert/strict";
import { book, currencyOf, type Holding, type Mark } from "@/core/portfolio/book";
import { inRupees, realizeFifo, type Trade } from "@/core/portfolio/trades";
import { priced, rupees } from "@/lib/money";

const hold = (symbol: string, kind: "stock" | "crypto", qty: number, avgCost: number): Holding => ({ id: symbol, symbol, kind, qty, avgCost });
const mark = (price: number, currency: string, changePct = 0): Mark => ({ price, currency, changePct });
const rates = { INR: 1, USD: 85 };

test("a book in two currencies is added up in one", () => {
  const { positions, totals } = book(
    [hold("RELIANCE.NS", "stock", 10, 1000), hold("NVDA", "stock", 2, 100)],
    new Map([["stock:RELIANCE.NS", mark(1200, "INR")], ["stock:NVDA", mark(150, "USD")]]),
    rates,
  );
  assert.equal(positions[0].value, 12_000);
  assert.equal(positions[1].value, 2 * 150 * 85);
  assert.equal(totals.value, 12_000 + 25_500);
  assert.equal(totals.cost, 10_000 + 17_000);
  assert.equal(totals.unpriced, 0);
  // The gain in percent is the holding's own, whatever the rate.
  assert.equal(positions[1].pnlPct, 50);
  // Price and cost stay as quoted, so the page can show what was really paid.
  assert.equal(positions[1].price, 150);
  assert.equal(positions[1].currency, "USD");
});

test("something with no price is left out, not counted as a loss", () => {
  const { positions, totals } = book(
    [hold("TCS.NS", "stock", 1, 3000), hold("BTC", "crypto", 1, 40_000)],
    new Map([["stock:TCS.NS", mark(3300, "INR")]]),
    rates,
  );
  assert.equal(positions[1].value, null);
  assert.equal(positions[1].pnl, null);
  assert.equal(totals.unpriced, 1);
  assert.equal(totals.pnl, 300);
  assert.equal(totals.pnlPct, 10);
});

test("a dollar with no exchange rate is not worth one rupee", () => {
  const { positions, totals } = book([hold("BTC", "crypto", 1, 40_000)], new Map([["crypto:BTC", mark(50_000, "USD")]]), { INR: 1 });
  assert.equal(positions[0].price, 50_000);
  assert.equal(positions[0].value, null);
  assert.equal(totals.value, 0);
  assert.equal(totals.unpriced, 1);

  const t = (symbol: string): Trade => ({ id: symbol, symbol, kind: "stock", side: "buy", qty: 1, price: 100, fees: 1, date: "2026-01-01" });
  const { trades, skipped } = inRupees([t("TCS.NS"), t("NVDA")], { INR: 1 });
  assert.deepEqual(trades.map((x) => x.symbol), ["TCS.NS"]);
  assert.deepEqual(skipped, ["NVDA"]);
});

test("a coin and a share with the same ticker do not swap prices", () => {
  const { positions } = book([hold("LINK", "crypto", 1, 5), hold("LINK", "stock", 1, 5)], new Map([["crypto:LINK", mark(8, "USD")]]), rates);
  assert.equal(positions[0].price, 8);
  assert.equal(positions[1].price, null);
});

test("what was banked is in rupees whatever it was sold in", () => {
  const t = (side: "buy" | "sell", price: number, date: string, fees = 0): Trade => ({ id: date, symbol: "NVDA", kind: "stock", side, qty: 2, price, fees, date });
  const { trades } = inRupees([t("buy", 100, "2026-01-01", 2), t("sell", 150, "2026-02-01")], rates);
  const [lot] = realizeFifo(trades);
  assert.equal(Math.round(lot.pnl), Math.round((300 - 202) * 85));
});

test("what a symbol is quoted in", () => {
  assert.equal(currencyOf("RELIANCE.NS", "stock"), "INR");
  assert.equal(currencyOf("500325.bo", "stock"), "INR");
  assert.equal(currencyOf("^NSEI", "stock"), "INR");
  assert.equal(currencyOf("AAPL", "stock"), "USD");
  assert.equal(currencyOf("BTC", "crypto"), "USD");
});

test("money is written the way it is read", () => {
  assert.equal(rupees(1234567), "₹12,34,567");
  assert.equal(rupees(-14174), "-₹14,174");
  assert.equal(rupees(-0.2), "₹0");
  assert.equal(rupees(null), "—");
  assert.equal(priced(141.83, "USD"), "$141.83");
  assert.equal(priced(2410, "INR"), "₹2,410.00");
  assert.equal(priced(12, "CHF"), "CHF 12.00");
});
