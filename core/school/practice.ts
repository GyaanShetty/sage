import { charges } from "./sums";

/**
 * The practice account: pretend money, real prices, real charges.
 *
 * Every row is a trade that was made here and nowhere else. The account is
 * worked out from them each time, so there is no balance to fall out of step.
 * Starting again leaves a marker rather than deleting anything.
 */

export const START = 1_000_000;

export interface Trade { id: string; side: "buy" | "sell"; symbol: string; qty: number; price: number; why: string; nifty: number | null; at: string }
export interface Spot { symbol: string; name?: string; qty: number; average: number; cost: number; price: number | null; value: number; gain: number; gainPct: number; why: string; since: string }
export interface Closed { symbol: string; qty: number; bought: number; sold: number; gain: number; gainPct: number; days: number; why: string; whyOut: string; at: string }
export interface Account {
  cash: number; value: number; invested: number; charges: number; gain: number; gainPct: number;
  /** What the same money in the Nifty would have done since the first trade. */
  niftyPct: number | null;
  spots: Spot[]; closed: Closed[]; trades: number;
}

export function account(trades: Trade[], price: Map<string, number>, niftyNow: number | null): Account {
  const rows = [...trades].sort((a, b) => a.at.localeCompare(b.at));
  let cash = START, spent = 0;
  const open = new Map<string, { qty: number; cost: number; why: string; since: string }>();
  const closed: Closed[] = [];
  for (const t of rows) {
    const value = t.qty * t.price, fee = charges(t.side, value).total;
    spent += fee;
    if (t.side === "buy") {
      cash -= value + fee;
      const o = open.get(t.symbol);
      open.set(t.symbol, o ? { qty: o.qty + t.qty, cost: o.cost + value + fee, why: o.why, since: o.since } : { qty: t.qty, cost: value + fee, why: t.why, since: t.at });
      continue;
    }
    const o = open.get(t.symbol);
    if (!o) continue;
    const qty = Math.min(t.qty, o.qty), cost = (o.cost / o.qty) * qty, got = qty * t.price - fee;
    cash += got;
    closed.push({
      symbol: t.symbol, qty, bought: cost / qty, sold: t.price, gain: got - cost, gainPct: ((got - cost) / cost) * 100,
      days: Math.max(0, Math.round((Date.parse(t.at) - Date.parse(o.since)) / 86_400_000)), why: o.why, whyOut: t.why, at: t.at,
    });
    if (o.qty - qty <= 0) open.delete(t.symbol); else open.set(t.symbol, { ...o, qty: o.qty - qty, cost: o.cost - cost });
  }
  const spots = [...open].map(([symbol, o]): Spot => {
    const now = price.get(symbol) ?? null, value = o.qty * (now ?? o.cost / o.qty);
    return { symbol, qty: o.qty, average: o.cost / o.qty, cost: o.cost, price: now, value, gain: value - o.cost, gainPct: ((value - o.cost) / o.cost) * 100, why: o.why, since: o.since };
  }).sort((a, b) => b.value - a.value);
  const invested = spots.reduce((a, s) => a + s.value, 0), value = cash + invested;
  const first = rows.find((t) => t.nifty)?.nifty ?? null;
  return {
    cash, value, invested, charges: spent, gain: value - START, gainPct: ((value - START) / START) * 100,
    niftyPct: first && niftyNow ? ((niftyNow - first) / first) * 100 : null,
    spots, closed: closed.reverse(), trades: rows.length,
  };
}

/** Why a trade can't be made, or null when it can. */
export function refuse(t: { side: "buy" | "sell"; symbol: string; qty: number; price: number; why: string }, a: Account): string | null {
  if (!Number.isInteger(t.qty) || t.qty < 1) return "Whole shares only, at least one.";
  if (t.why.trim().length < 8) return "Write down why. That is the part you'll learn from.";
  if (t.side === "buy") {
    const need = t.qty * t.price + charges("buy", t.qty * t.price).total;
    return need > a.cash ? `That costs ₹${Math.round(need).toLocaleString("en-IN")} and there is ₹${Math.round(a.cash).toLocaleString("en-IN")} left.` : null;
  }
  const have = a.spots.find((s) => s.symbol === t.symbol)?.qty ?? 0;
  return t.qty > have ? (have ? `You hold ${have}.` : "You don't hold any.") : null;
}
