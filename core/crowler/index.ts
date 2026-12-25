/**
 * Stock Crowler, from SAGE's side.
 *
 * The crawler is its own Python service (services/crowler). It pulls every NSE
 * closing price and the market headlines once a day, keeps them in a file, and
 * answers questions about them over HTTP. SAGE never imports it: it asks.
 *
 * Two things are changed on the way through.
 *
 * It knows about a portfolio, and unless a broker has been connected that
 * portfolio is the demo one it ships with. "You hold 40 shares of INFY" is
 * then simply untrue, so nothing it says about holdings is passed on. What he
 * holds is SAGE's to say, from his own portfolio page.
 *
 * And its links come out of RSS feeds, so only http links are let through.
 */

export type CrowlerStatus = "ready" | "empty" | "down" | "unset";

export interface Mover { symbol: string; exchange: string | null; open: number; close: number; volume: number | null; changePct: number; held: boolean }
export interface Headline { title: string; url: string; source: string; at: string | null; summary: string }
export interface Breadth { date: string | null; total: number; up: number; down: number; flat: number; avg: number }

export interface Overview {
  status: CrowlerStatus;
  breadth: Breadth | null;
  gainers: Mover[];
  losers: Mover[];
  /** His own holdings, priced from the same close. */
  mine: Mover[];
  news: Headline[];
  sources: { name: string; ok: boolean; at: string | null; error: string | null }[];
}

export interface Ticker {
  symbol: string; sector: string | null; date: string | null; open: number | null; close: number | null;
  changePct: number | null; news: Headline[]; learn: { slug: string; title: string }[]; held: number | null;
}

export interface Card { slug: string; title: string; body: string; quiz: { q: string; options: string[]; answer: number }[]; status: "new" | "due" | "scheduled"; due: string | null }
export interface Digest { profile: string; framework: { equity: number; debt: number; gold: number; label: string }; text: string; sources: Headline[]; disclaimer: string }

type Row = Record<string, unknown>;
const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const rows = (v: unknown): Row[] => (Array.isArray(v) ? (v.filter((x) => x && typeof x === "object") as Row[]) : []);

/** "RELIANCE.BSE", "NSE:RELIANCE", "reliance.ns": one company. */
export const bareSymbol = (s: string): string => s.trim().toUpperCase().replace(/^(NSE|BSE):/, "").replace(/\.(NSE|BSE|NS|BO)$/, "");

/** What a search or a URL may ask for. NSE symbols include & and -. */
export const isSymbol = (s: string): boolean => /^[A-Z0-9][A-Z0-9&-]{0,24}$/.test(s);

export function toHeadline(r: Row): Headline | null {
  const url = str(r.url), title = str(r.title).trim();
  if (!title || !/^https?:\/\//i.test(url)) return null;
  return { title, url, source: str(r.source) || "Unknown", at: str(r.published_at) || null, summary: str(r.summary).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 400) };
}
export const toHeadlines = (v: unknown): Headline[] => rows(v).map(toHeadline).filter((h) => h !== null);

export function toMover(r: Row, held: ReadonlySet<string>): Mover | null {
  const symbol = str(r.symbol), open = num(r.open), close = num(r.close);
  if (!symbol || open === null || close === null || open <= 0) return null;
  return {
    symbol, exchange: str(r.exchange) || null, open, close, volume: num(r.volume),
    changePct: num(r.change_pct) ?? Math.round(((close - open) / open) * 10_000) / 100,
    held: held.has(bareSymbol(symbol)),
  };
}

export function toBreadth(p: Row | null): Breadth | null {
  if (!p || !num(p.total)) return null;
  return { date: str(p.date) || null, total: num(p.total) ?? 0, up: num(p.advancers) ?? 0, down: num(p.decliners) ?? 0, flat: num(p.unchanged) ?? 0, avg: num(p.avg_change) ?? 0 };
}

export function toTicker(r: Row, held: number | null): Ticker {
  const price = (r.price ?? null) as Row | null;
  const open = num(price?.open), close = num(price?.close);
  const sector = str(r.what_this_is).match(/\(sector: ([^)]+)\)/)?.[1] ?? null;
  return {
    symbol: str(r.symbol), sector: sector === "Unclassified" ? null : sector,
    date: str(price?.date) || null, open, close,
    changePct: open && close !== null ? Math.round(((close - open) / open) * 10_000) / 100 : null,
    news: toHeadlines(r.news), held,
    learn: rows(r.learn).map((l) => ({ slug: str(l.slug), title: str(l.title) })),
  };
}

export function toCard(r: Row): Card {
  const status = str(r.status);
  return {
    slug: str(r.slug), title: str(r.title), body: str(r.body_md),
    quiz: rows(r.quiz).map((q) => ({ q: str(q.q), options: (Array.isArray(q.options) ? q.options : []).map(String), answer: num(q.answer_idx) ?? 0 })),
    status: status === "due" || status === "scheduled" ? status : "new", due: str(r.due_date) || null,
  };
}

/** One line for the top of the page and for the assistant. */
export function sayBreadth(b: Breadth): string {
  const n = (v: number) => v.toLocaleString("en-IN");
  const lead = b.up > b.down * 1.2 ? "More rose than fell" : b.down > b.up * 1.2 ? "More fell than rose" : "Evenly split";
  return `${lead}: ${n(b.up)} up, ${n(b.down)} down.`;
}
