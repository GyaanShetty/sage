/**
 * What a price history says.
 *
 * Everything here is arithmetic on daily candles, so a company file needs no
 * paid feed: returns over each stretch, how far it has fallen before, how
 * widely it swings, how much of that is the market. All of it describes the
 * past and none of it is a view.
 */

export interface Candle { t: number; o: number; h: number; l: number; c: number; v: number }

const DAY = 86_400_000;
const YEAR = 252;

/** The mean of the last `n` closes at each point, null until there are enough. */
export function average(c: { c: number }[], n: number): (number | null)[] {
  let sum = 0;
  return c.map((x, i) => { sum += x.c; if (i >= n) sum -= c[i - n].c; return i >= n - 1 ? sum / n : null; });
}

const lastAt = (c: Candle[], t: number): Candle | null => {
  let lo = 0, hi = c.length - 1, at = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (c[m].t <= t) { at = m; lo = m + 1; } else hi = m - 1; }
  return at < 0 ? null : c[at];
};

export const STRETCHES = [["1 month", 30], ["6 months", 182], ["1 year", 365], ["3 years", 1096], ["5 years", 1826]] as const;

/** Return over each stretch in percent; over a year and up it is per year. */
export function returns(c: Candle[]): { label: string; pct: number; yearly: boolean }[] {
  if (c.length < 2) return [];
  const last = c[c.length - 1];
  return STRETCHES.flatMap(([label, days]) => {
    const from = lastAt(c, last.t - days * DAY);
    // Five years of data starts a day or two inside five years ago.
    const at = from ?? (last.t - c[0].t >= days * DAY * 0.985 ? c[0] : null);
    if (!at || at.c <= 0) return [];
    const x = last.c / at.c, years = days / 365;
    return [{ label, pct: (years > 1.01 ? x ** (1 / years) - 1 : x - 1) * 100, yearly: years > 1.01 }];
  });
}

export interface Fall { pct: number; peak: number; trough: number; back: number | null }

/** The worst fall from a high, and when it was made good, if it was. */
export function worstFall(c: Candle[]): Fall | null {
  let top = 0, worst: { pct: number; p: number; t: number } | null = null;
  for (let i = 1; i < c.length; i++) {
    if (c[i].c > c[top].c) top = i;
    const pct = (c[i].c / c[top].c - 1) * 100;
    if (pct < 0 && (!worst || pct < worst.pct)) worst = { pct, p: top, t: i };
  }
  if (!worst) return null;
  const { p, t } = worst;
  return { pct: worst.pct, peak: c[p].t, trough: c[t].t, back: c.slice(t).find((x) => x.c >= c[p].c)?.t ?? null };
}

const moves = (c: Candle[]) => c.slice(1).map((x, i) => Math.log(x.c / c[i].c));

/** Yearly volatility in percent, from the last year of daily moves. */
export function swing(c: Candle[]): number | null {
  const m = moves(c.slice(-YEAR - 1));
  if (m.length < 40) return null;
  const mean = m.reduce((a, b) => a + b, 0) / m.length;
  return Math.sqrt(m.reduce((a, b) => a + (b - mean) ** 2, 0) / (m.length - 1)) * Math.sqrt(YEAR) * 100;
}

const dayOf = (t: number) => Math.floor((t + 5.5 * 3_600_000) / DAY);

/** How much it moves for each 1% on the market, matched day by day over a year. */
export function beta(c: Candle[], market: Candle[]): { beta: number; link: number } | null {
  const by = new Map(market.map((x) => [dayOf(x.t), x.c]));
  const both = c.slice(-YEAR - 1).flatMap((x) => { const m = by.get(dayOf(x.t)); return m ? [[x.c, m] as const] : []; });
  if (both.length < 60) return null;
  const a: number[] = [], b: number[] = [];
  for (let i = 1; i < both.length; i++) { a.push(both[i][0] / both[i - 1][0] - 1); b.push(both[i][1] / both[i - 1][1] - 1); }
  const ma = a.reduce((x, y) => x + y, 0) / a.length, mb = b.reduce((x, y) => x + y, 0) / b.length;
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < a.length; i++) { cov += (a[i] - ma) * (b[i] - mb); va += (a[i] - ma) ** 2; vb += (b[i] - mb) ** 2; }
  return vb && va ? { beta: cov / vb, link: cov / Math.sqrt(va * vb) } : null;
}

export interface Reading {
  price: number; day: number | null; high: number; low: number; at: number;
  /** 0 at the year's low, 1 at its high. */
  place: number;
  returns: ReturnType<typeof returns>; fall: Fall | null; swing: number | null;
  beta: ReturnType<typeof beta>; over200: number | null;
  /** Rupees traded on a middling day this quarter. */
  traded: number | null;
}

export function read(c: Candle[], market: Candle[] = []): Reading | null {
  if (c.length < 2) return null;
  const last = c[c.length - 1], year = c.filter((x) => x.t > last.t - 365 * DAY);
  const high = Math.max(...year.map((x) => x.h)), low = Math.min(...year.map((x) => x.l));
  const long = average(c, 200)[c.length - 1];
  const money = c.slice(-60).map((x) => x.v * x.c).filter((x) => x > 0).sort((a, b) => a - b);
  return {
    price: last.c, day: (last.c / c[c.length - 2].c - 1) * 100, high, low, at: last.t,
    place: high > low ? (last.c - low) / (high - low) : 0.5,
    returns: returns(c), fall: worstFall(c), swing: swing(c), beta: market.length ? beta(c, market) : null,
    over200: long ? (last.c / long - 1) * 100 : null, traded: money.length ? money[Math.floor(money.length / 2)] : null,
  };
}

/** Several histories on one scale: each starts at 100 on the first day they all have. */
export function together(sets: { symbol: string; c: Candle[] }[]): { symbol: string; points: { t: number; v: number }[] }[] {
  const full = sets.filter((s) => s.c.length > 1);
  if (!full.length) return [];
  const from = Math.max(...full.map((s) => s.c[0].t));
  return full.flatMap((s) => {
    const c = s.c.filter((x) => dayOf(x.t) >= dayOf(from));
    return c.length > 1 ? [{ symbol: s.symbol, points: c.map((x) => ({ t: x.t, v: (x.c / c[0].c) * 100 })) }] : [];
  });
}
