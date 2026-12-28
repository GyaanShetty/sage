/**
 * What the holdings are worth, in one currency.
 *
 * A share in Mumbai is quoted in rupees, one in New York and every coin in
 * dollars. Adding those up as they come gives a number in no currency at all,
 * so each line is turned into rupees first. The price and what was paid stay as
 * quoted, because that is how a person remembers them.
 */
export interface Holding {
  id: string;
  symbol: string;      // BTC, ETH, AAPL, RELIANCE.NS…
  kind: "crypto" | "stock";
  qty: number;
  avgCost: number;     // per unit, in the currency it is quoted in
  thesis?: string | null;
}

export interface Position extends Holding {
  /** What `price` and `avgCost` are quoted in. */
  currency: string;
  price: number | null;
  /** The rest are rupees. Null when there is no price, or no rate to turn it into rupees. */
  value: number | null;
  cost: number | null;
  pnl: number | null;
  pnlPct: number | null;
  change24h: number | null;
}

export interface Totals {
  value: number;
  cost: number;
  pnl: number;
  pnlPct: number;
  /** Holdings left out of every figure above because they could not be priced. */
  unpriced: number;
}

export interface Mark { price: number; changePct: number; currency: string }

/** What a holding is quoted in, before any feed has said so. */
export function currencyOf(symbol: string, kind: "crypto" | "stock"): string {
  return kind === "stock" && /(\.(NS|BO)|^\^(NSEI|BSESN|NSEBANK))$/i.test(symbol) ? "INR" : "USD";
}

/** Price every holding, and total only the ones that have a price. */
export function book(holdings: Holding[], marks: Map<string, Mark>, rates: Record<string, number>): { positions: Position[]; totals: Totals } {
  const positions: Position[] = holdings.map((h) => {
    const mark = marks.get(`${h.kind}:${h.symbol.toUpperCase()}`);
    const currency = mark?.currency || currencyOf(h.symbol, h.kind);
    const rate = rates[currency] ?? null;
    const cost = rate == null ? null : h.qty * h.avgCost * rate;
    const value = rate == null || !mark ? null : h.qty * mark.price * rate;
    // Both sides use today's rate, so this is what the holding did, not what the rupee did.
    const pnl = value != null && cost != null ? value - cost : null;
    return {
      ...h, currency, price: mark?.price ?? null, value, cost, pnl,
      pnlPct: pnl != null && cost ? (pnl / cost) * 100 : null,
      change24h: mark?.changePct ?? null,
    };
  });

  // What was paid for something with no price is not a loss, so it stays out of
  // both sides. Counting only its cost showed a missed quote as money gone.
  const known = positions.filter((p) => p.value != null && p.cost != null);
  const value = known.reduce((a, p) => a + p.value!, 0);
  const cost = known.reduce((a, p) => a + p.cost!, 0);
  return {
    positions,
    totals: { value, cost, pnl: value - cost, pnlPct: cost > 0 ? ((value - cost) / cost) * 100 : 0, unpriced: positions.length - known.length },
  };
}

/**
 * What the holdings add to a net worth.
 *
 * A gain can leave out what has no price. A net worth can't: a slow feed took
 * the shares off it and the rest looked like money lost overnight. So one with
 * no price stands at what was paid, as gold and funds do. With no exchange rate
 * either there is nothing to say in rupees, and `missing` counts those.
 */
export function standing({ positions, totals }: { positions: Position[]; totals: Totals }): { now: number; cost: number; count: number; atCost: number; missing: number } {
  const paid = positions.filter((p) => p.value == null && p.cost != null).reduce((a, p) => a + p.cost!, 0);
  const missing = positions.filter((p) => p.cost == null).length;
  return { now: totals.value + paid, cost: totals.cost + paid, count: positions.length, atCost: totals.unpriced - missing, missing };
}
