/**
 * The arithmetic behind the benches and the practice account.
 *
 * Pure, and tested against figures worked out by hand. The Indian rates sit
 * here once: the tax bench, the charges bench and the practice account all
 * read these, so the lesson and the bill can't tell different stories.
 */

/** NSE delivery and intraday, checked December 2026 against a broker's published table. */
export const RATES = {
  stt: { delivery: 0.001, intradaySell: 0.00025 },
  stampBuy: { delivery: 0.00015, intraday: 0.00003 },
  exchange: 0.0000307,
  sebi: 0.000001,
  gst: 0.18,
  /** Flat, per company per day, on a delivery sale. Brokers differ by a few rupees. */
  demat: 15.34,
  stcg: 0.2, ltcg: 0.125, ltcgFree: 125_000, cess: 0.04, ltcgMonths: 12,
} as const;

const paise = (n: number) => Math.round(n * 100) / 100;

export interface Charges { stt: number; stamp: number; exchange: number; sebi: number; gst: number; demat: number; total: number }

/** One leg of a trade. Brokerage on delivery is taken as nil. */
export function charges(side: "buy" | "sell", value: number, intraday = false): Charges {
  const v = Math.max(0, value);
  // STT and stamp duty are rounded to the rupee on a contract note.
  const stt = Math.round(v * (intraday ? (side === "sell" ? RATES.stt.intradaySell : 0) : RATES.stt.delivery));
  const stamp = side === "buy" ? Math.round(v * (intraday ? RATES.stampBuy.intraday : RATES.stampBuy.delivery)) : 0;
  const exchange = paise(v * RATES.exchange), sebi = paise(v * RATES.sebi);
  const gst = paise((exchange + sebi) * RATES.gst);
  const demat = side === "sell" && !intraday && v > 0 ? RATES.demat : 0;
  return { stt, stamp, exchange, sebi, gst, demat, total: paise(stt + stamp + exchange + sebi + gst + demat) };
}

/** Money put in monthly, at the start of each month, raised by `step` each year. */
export function monthly(amount: number, rate: number, years: number, step = 0): { put: number; end: number; path: { year: number; put: number; end: number }[] } {
  const r = rate / 12;
  let put = 0, end = 0, now = amount;
  const path = [{ year: 0, put: 0, end: 0 }];
  for (let y = 1; y <= years; y++) {
    for (let m = 0; m < 12; m++) { put += now; end = (end + now) * (1 + r); }
    now *= 1 + step;
    path.push({ year: y, put, end });
  }
  return { put, end, path };
}

export const grow = (now: number, rate: number, years: number): number => now * (1 + rate) ** years;

/** What it takes to get back. 0.5 needs 1, which is 100%. */
export const climbBack = (loss: number): number => (loss >= 1 ? Infinity : loss / (1 - loss));

export function sized(money: number, risk: number, entry: number, exit: number): { shares: number; cost: number; loses: number; perShare: number } {
  const perShare = Math.abs(entry - exit);
  if (!(perShare > 0) || !(entry > 0)) return { shares: 0, cost: 0, loses: 0, perShare: 0 };
  // Never more than the account holds: a tight exit would otherwise ask for it.
  const shares = Math.max(0, Math.floor(Math.min((money * risk) / perShare, money / entry)));
  return { shares, cost: shares * entry, loses: shares * perShare, perShare };
}

/** What a price turns into if earnings grow and the P/E settles somewhere else. */
export function peThen(price: number, eps: number, growth: number, years: number, pe: number): { now: number; eps: number; price: number; yearly: number } {
  const e = grow(eps, growth, years), then = e * pe;
  return { now: eps > 0 ? price / eps : NaN, eps: e, price: then, yearly: price > 0 && then > 0 ? (then / price) ** (1 / years) - 1 : NaN };
}

/** Cash a business will give, in today's money. Rates as fractions. */
export function worthOf(cash: number, growth: number, years: number, forever: number, discount: number): { near: number; far: number; total: number; path: number[] } | null {
  if (discount <= forever) return null;
  let near = 0, c = cash;
  const path: number[] = [];
  for (let y = 1; y <= years; y++) { c *= 1 + growth; const v = c / (1 + discount) ** y; near += v; path.push(v); }
  const far = (c * (1 + forever)) / (discount - forever) / (1 + discount) ** years;
  return { near, far, total: near + far, path };
}

/** The price of a bond paying `coupon` a year on 100, when new ones pay `market`. */
export function bondPrice(coupon: number, market: number, years: number): number {
  let p = 0;
  for (let y = 1; y <= years; y++) p += (coupon * 100) / (1 + market) ** y;
  return p + 100 / (1 + market) ** years;
}

/** How much a basket of `n` equal holdings swings, when each swings `each` and any two move together by `link`. */
export const basketSwing = (each: number, n: number, link: number): number => each * Math.sqrt(1 / n + (1 - 1 / n) * link);

export type Right = "call" | "put";
export type Side = "buy" | "sell";

/** Profit on one share's worth of option at the end, premium counted. */
export function payoff(right: Right, side: Side, strike: number, premium: number, spot: number): number {
  const worth = right === "call" ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  return side === "buy" ? worth - premium : premium - worth;
}

/** Normal distribution, to about seven places (Abramowitz and Stegun 26.2.17). */
function phi(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const tail = 0.3989422804 * Math.exp((-x * x) / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - tail : tail;
}

/** Black-Scholes, for showing what time does. No dividends. */
export function optionValue(right: Right, spot: number, strike: number, days: number, vol: number, rate = 0.065): number {
  if (days <= 0 || vol <= 0) return right === "call" ? Math.max(0, spot - strike) : Math.max(0, strike - spot);
  const t = days / 365, s = vol * Math.sqrt(t);
  const d1 = (Math.log(spot / strike) + (rate + (vol * vol) / 2) * t) / s, d2 = d1 - s, k = strike * Math.exp(-rate * t);
  return right === "call" ? spot * phi(d1) - k * phi(d2) : k * phi(-d2) - spot * phi(-d1);
}

/** Tax on one sale of listed shares, the only gain of the year. */
export function gainsTax(gain: number, months: number): { kind: "short" | "long"; free: number; taxed: number; rate: number; tax: number; keep: number } {
  const kind = months > RATES.ltcgMonths ? "long" : "short";
  const free = kind === "long" ? Math.min(Math.max(0, gain), RATES.ltcgFree) : 0;
  const taxed = Math.max(0, gain - free), rate = kind === "long" ? RATES.ltcg : RATES.stcg;
  const tax = Math.round(taxed * rate * (1 + RATES.cess));
  return { kind, free, taxed, rate, tax, keep: gain - tax };
}

/** What a sum buys later, in today's rupees, after tax on the interest each year. */
export function realValue(now: number, rate: number, slab: number, inflation: number, years: number): { says: number; buys: number; yearly: number } {
  const net = rate * (1 - slab);
  return { says: grow(now, net, years), buys: now * ((1 + net) / (1 + inflation)) ** years, yearly: (1 + net) / (1 + inflation) - 1 };
}

export interface Level { price: number; qty: number }

/** A market order working its way through the queue. */
export function fill(queue: Level[], qty: number): { got: number; average: number; worst: number; eaten: number[] } {
  let left = qty, cost = 0, worst = 0;
  const eaten = queue.map((l) => { const take = Math.min(left, l.qty); left -= take; cost += take * l.price; if (take) worst = l.price; return take; });
  const got = qty - left;
  return { got, average: got ? cost / got : 0, worst, eaten };
}

/** What a candle's shape says about its day. */
export function candleSays({ o, h, l, c }: { o: number; h: number; l: number; c: number }): string {
  const range = h - l;
  if (range <= 0) return "Nothing traded away from one price.";
  const body = Math.abs(c - o) / range, up = (h - Math.max(o, c)) / range, down = (Math.min(o, c) - l) / range;
  if (body < 0.1) return up > 0.3 && down > 0.3 ? "Pushed both ways and ended where it began. Nobody won." : up > down ? "Rose, was sold, and gave all of it back." : "Fell, was bought, and got all of it back.";
  const who = c > o ? "Buyers" : "Sellers";
  if (body > 0.75) return `${who} had it from the open to the close.`;
  if (down > 0.5) return `Sold off hard during the day, then bought back. It closed ${c > o ? "above" : "just below"} its open.`;
  if (up > 0.5) return `Ran up during the day and couldn't hold it. It closed ${c > o ? "just above" : "below"} its open.`;
  return `${who} ended the day ahead, with some argument on the way.`;
}
