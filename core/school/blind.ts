import type { Candle } from "@/core/stocks/read";

/**
 * Real price histories with the name taken off.
 *
 * Ninety trading days are shown and the next twenty are guessed. Prices are
 * restated so the first close is 100, because a level like ₹2,900 is a name
 * for anyone who follows the market.
 */

export const SHOWN = 90, HIDDEN = 20;

/** Large and mid-sized NSE companies with long histories. A list to draw from, not a view on any of them. */
export const POOL = [
  "RELIANCE", "TCS", "HDFCBANK", "ICICIBANK", "INFY", "ITC", "SBIN", "BHARTIARTL", "KOTAKBANK", "LT", "AXISBANK", "HINDUNILVR", "MARUTI", "SUNPHARMA", "TITAN",
  "ASIANPAINT", "ULTRACEMCO", "NESTLEIND", "WIPRO", "HCLTECH", "TECHM", "TATASTEEL", "JSWSTEEL", "HINDALCO", "ONGC", "NTPC", "POWERGRID", "COALINDIA", "BPCL", "IOC",
  "GAIL", "CIPLA", "DRREDDY", "DIVISLAB", "APOLLOHOSP", "BAJFINANCE", "BAJAJFINSV", "HEROMOTOCO", "EICHERMOT", "BRITANNIA", "DABUR", "MARICO", "COLPAL", "PIDILITIND",
  "HAVELLS", "VOLTAS", "TRENT", "DLF", "GODREJPROP", "INDIGO", "PAGEIND", "MRF", "BOSCHLTD", "SIEMENS", "ABB", "CUMMINSIND", "BEL", "HAL", "SAIL", "VEDL",
];

export interface Blind { symbol: string; shown: Candle[]; hidden: Candle[]; from: string; move: number }

export function cut(symbol: string, all: Candle[], at: number): Blind | null {
  if (all.length < SHOWN + HIDDEN) return null;
  const start = Math.min(Math.max(0, Math.floor(at * (all.length - SHOWN - HIDDEN + 1))), all.length - SHOWN - HIDDEN);
  const k = 100 / all[start].c;
  const cutAt = all.slice(start, start + SHOWN + HIDDEN).map((x) => ({ t: x.t, o: x.o * k, h: x.h * k, l: x.l * k, c: x.c * k, v: x.v }));
  const shown = cutAt.slice(0, SHOWN), hidden = cutAt.slice(SHOWN);
  return { symbol, shown, hidden, from: new Date(all[start].t).toISOString().slice(0, 10), move: (hidden[HIDDEN - 1].c / shown[SHOWN - 1].c - 1) * 100 };
}

export interface Guess { symbol: string; from: string; up: boolean; sure: number; move: number; at: string }
export interface Eye {
  n: number; right: number;
  /** Average stated certainty, 0.5 to 1. */
  sure: number;
  /** Mean squared error of the stated odds. A coin scores 0.25, and lower is better. */
  score: number;
  /** For each band of certainty, how often it was right. */
  bands: { from: number; n: number; right: number }[];
}

export const wasRight = (g: Guess): boolean => (g.move >= 0) === g.up;

export function eye(guesses: Guess[]): Eye | null {
  if (!guesses.length) return null;
  const bands = [0.5, 0.6, 0.7, 0.8, 0.9].map((from) => {
    const of = guesses.filter((g) => g.sure >= from - 1e-9 && (from === 0.9 || g.sure < from + 0.1 - 1e-9));
    return { from, n: of.length, right: of.filter(wasRight).length };
  });
  return {
    n: guesses.length, right: guesses.filter(wasRight).length,
    sure: guesses.reduce((a, g) => a + g.sure, 0) / guesses.length,
    score: guesses.reduce((a, g) => a + (g.sure - (wasRight(g) ? 1 : 0)) ** 2, 0) / guesses.length, bands,
  };
}

/** One sentence on it, and honest about how little a few tries prove. */
export function sayEye(e: Eye): string {
  const hit = Math.round((e.right / e.n) * 100), sure = Math.round(e.sure * 100);
  if (e.n < 10) return `Right ${e.right} of ${e.n}. Too few to mean anything; ask again at thirty.`;
  const over = sure - hit;
  const lead = `Right ${hit}% of the time, and ${sure}% sure on average.`;
  if (over > 8) return `${lead} More certain than the record supports.`;
  if (over < -8) return `${lead} Better than you give yourself credit for, so far.`;
  return `${lead} About as sure as you should be.`;
}
