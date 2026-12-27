import { createHmac } from "node:crypto";
import { listHoldings } from "@/core/portfolio/store";
import {
  bareSymbol, isSymbol, toBreadth, toHeadlines, toMover, toTicker,
  type Digest, type Mover, type Overview, type Ticker,
} from "./index";

/** Asking the crawler. Server only: what it is asked with is a secret. */

const LOCAL = "http://127.0.0.1:8787";

/**
 * Where it is, or null when there is nowhere to ask.
 *
 * On the live site it is a function in this same project (api/nse.py). A
 * preview has one too, but behind Vercel's own sign-in, which a server cannot
 * get past. On a laptop the default address is worth trying.
 */
export function crowlerUrl(env: NodeJS.ProcessEnv = process.env): string | null {
  const set = env.CROWLER_URL?.trim().replace(/\/+$/, "");
  if (set) return set;
  if (!env.VERCEL) return LOCAL;
  const live = env.VERCEL_ENV === "production" && env.VERCEL_PROJECT_PRODUCTION_URL;
  return live && env.CRON_SECRET ? `https://${live}/api/nse` : null;
}

/** Whether somebody meant there to be one, so that silence is a fault. */
export const crowlerExpected = (env: NodeJS.ProcessEnv = process.env): boolean => {
  const url = crowlerUrl(env);
  return url !== null && url !== LOCAL;
};

/**
 * A crawler somewhere else is given CROWLER_TOKEN. The one in this project
 * works its token out from the secret both ends already hold (`token` in
 * services/crowler/core/app/hosted.py), and that secret is never sent to an
 * address somebody typed in.
 */
export function crowlerToken(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.CROWLER_URL?.trim() || !env.VERCEL) return env.CROWLER_TOKEN || null;
  return env.CRON_SECRET ? createHmac("sha256", env.CRON_SECRET).update("crowler").digest("hex") : null;
}

export class CrowlerDown extends Error {}

async function ask(path: string, opts: { body?: unknown; ms?: number } = {}): Promise<unknown> {
  const base = crowlerUrl();
  if (!base) throw new CrowlerDown("There is no crawler here");
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["content-type"] = "application/json";
  const token = crowlerToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      method: opts.body === undefined ? "GET" : "POST", headers, cache: "no-store",
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: AbortSignal.timeout(opts.ms ?? 8_000),
    });
  } catch (e) {
    throw new CrowlerDown((e as Error).name === "TimeoutError" ? "The crawler took too long" : "The crawler is not running");
  }
  if (!res.ok) throw new CrowlerDown(`The crawler answered ${res.status}`);
  return res.json();
}

type Row = Record<string, unknown>;

const held = async (): Promise<Map<string, number>> => {
  const list = await listHoldings().catch(() => []);
  return new Map(list.map((h) => [bareSymbol(h.symbol), h.qty]));
};

const blank = (status: Overview["status"]): Overview => ({ status, breadth: null, gainers: [], losers: [], mine: [], news: [], sources: [] });

export async function overview(limit = 12): Promise<Overview> {
  if (!crowlerUrl()) return blank("unset");
  const n = Math.min(50, Math.max(1, Math.round(limit)));
  try {
    const [pulse, movers, news, sources, own] = await Promise.all([
      ask("/market/pulse"), ask(`/markets/movers?limit=${n}`), ask("/news?limit=40"), ask("/sources"), held(),
    ]);
    const names = new Set(own.keys());
    const side = (k: "gainers" | "losers") => (((movers as Row)[k] ?? []) as Row[]).map((r) => toMover(r, names)).filter((m) => m !== null);
    // A crypto holding or a fund has no NSE close; those just come back empty.
    const mine = await Promise.all([...names].filter(isSymbol).slice(0, 30).map((s) => ask(`/quote/${encodeURIComponent(s)}`).then((r) => toMover(r as Row, names)).catch(() => null)));
    const breadth = toBreadth(pulse as Row);
    return {
      status: breadth ? "ready" : "empty", breadth, gainers: side("gainers"), losers: side("losers"),
      mine: mine.filter((m): m is Mover => m !== null).sort((a, b) => b.changePct - a.changePct),
      news: toHeadlines(news),
      sources: (sources as Row[]).map((s) => ({ name: String(s.name), ok: s.status === "ok", at: (s.last_success as string) ?? null, error: (s.error as string) ?? null })),
    };
  } catch (e) {
    if (e instanceof CrowlerDown) return blank("down");
    throw e;
  }
}

export async function search(q: string): Promise<{ symbol: string; close: number | null }[]> {
  const r = (await ask(`/tickers/search?q=${encodeURIComponent(q.slice(0, 24))}&limit=12`)) as Row[];
  return r.map((x) => ({ symbol: String(x.symbol), close: typeof x.close === "number" ? x.close : null }));
}

export async function ticker(symbol: string): Promise<Ticker> {
  const s = bareSymbol(symbol);
  if (!isSymbol(s)) throw new Error("Not a symbol");
  const [r, own] = await Promise.all([ask(`/ticker/${encodeURIComponent(s)}/context`), held()]);
  return toTicker(r as Row, own.get(s) ?? null);
}

/** Every close on the exchange plus the feeds. Tens of seconds, politely. */
export async function refresh(): Promise<{ prices: number; date: string | null; news: number; errors: string[] }> {
  const r = (await ask("/market/refresh", { body: {}, ms: 50_000 })) as Row;
  const prices = Number(r.prices_added) || 0;
  return {
    prices, date: (r.price_date as string) ?? null, news: Number(r.news_added) || 0,
    // It walks back over weekends and holidays, so a missing day is only a
    // fault if no day at all was found.
    errors: ((r.errors as string[]) ?? []).filter((e) => prices === 0 || !e.startsWith("prices ")),
  };
}

/** Every company that moved in the last close, the most money traded first: symbol, close, move in percent, rupees traded. */
export async function market(): Promise<{ date: string | null; rows: [string, number, number, number][] }> {
  const [r, pulse] = await Promise.all([ask("/markets/movers?limit=5000", { ms: 20_000 }) as Promise<Row>, ask("/market/pulse") as Promise<Row>]);
  const all = [...((r.gainers ?? []) as Row[]), ...((r.losers ?? []) as Row[])].map((x) => toMover(x, new Set())).filter((m) => m !== null);
  return {
    date: (pulse.date as string) ?? null,
    rows: all.map((m): [string, number, number, number] => [m.symbol, m.close, Math.round(m.changePct * 100) / 100, Math.round(m.close * (m.volume ?? 0))]).sort((x, y) => y[3] - x[3]),
  };
}

export async function digest(plan: { goal: string; horizon: string; risk: string; monthly: number | null }): Promise<Digest> {
  const r = (await ask("/digest", { body: { goal_text: plan.goal, horizon: plan.horizon, risk: plan.risk, monthly_amount: plan.monthly }, ms: 45_000 })) as Row;
  const f = (r.framework ?? {}) as Row;
  return {
    profile: String(r.profile ?? ""), text: String(r.digest_md ?? ""), sources: toHeadlines(r.sources), disclaimer: String(r.disclaimer ?? ""),
    framework: { equity: Number(f.equity) || 0, debt: Number(f.debt) || 0, gold: Number(f.gold) || 0, label: String(f.label ?? "") },
  };
}

/** For the health page: is it there, and how old is what it knows. */
export async function crowlerHealth(): Promise<{ configured: boolean; up: boolean; date: string | null }> {
  // Only a crawler that is meant to be there can be broken. The laptop address
  // having nobody home is not a fault, but somebody home there does count.
  const named = crowlerExpected();
  if (!crowlerUrl()) return { configured: false, up: false, date: null };
  try {
    const p = (await ask("/market/pulse", { ms: named ? 4_000 : 1_000 })) as Row;
    return { configured: true, up: true, date: (p.date as string) ?? null };
  } catch { return { configured: named, up: false, date: null }; }
}
