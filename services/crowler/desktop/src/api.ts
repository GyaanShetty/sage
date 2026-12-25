// Thin client for the local core REST API. Nothing leaves the machine.
const BASE =
  (import.meta as any).env?.VITE_CORE_URL ?? "http://127.0.0.1:8787";

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${BASE}${path}`);
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  return r.json() as Promise<T>;
}
async function post<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!r.ok) throw new Error(`${path} -> ${r.status}`);
  return r.json() as Promise<T>;
}

export const fmtINR = (n: number | null | undefined) =>
  n == null ? "—" : "₹" + Math.round(n).toLocaleString("en-IN");

// ---- market pulse ----
export interface MoverLite { symbol: string; change_pct: number; }
export interface Pulse {
  date: string | null;
  total: number;
  advancers: number;
  decliners: number;
  unchanged: number;
  breadth_pct: number;
  avg_change: number;
  top_gainer: MoverLite | null;
  top_loser: MoverLite | null;
}

export interface Mover {
  symbol: string;
  exchange: string;
  open: number;
  close: number;
  volume: number | null;
  change_pct: number;
}
export interface Movers {
  date: string | null;
  basis: string;
  gainers: Mover[];
  losers: Mover[];
}

// ---- ticker explorer ----
export interface SearchHit { symbol: string; exchange: string; date: string; close: number; }
export interface NewsLite { title: string; url: string; source: string; published_at: string | null; }
export interface TickerPrice { symbol: string; exchange: string; date: string; open: number; close: number; }
export interface TickerContext {
  symbol: string;
  what_this_is: string;
  fit: string;
  price: TickerPrice | null;
  news: NewsLite[];
  held: boolean;
  learn: { slug: string; title: string }[];
  disclaimer: string;
}

// ---- digest ----
export interface Source { n: number; title: string; url: string; source: string; published_at: string | null; }
export interface Framework {
  equity: number; debt: number; gold: number;
  equity_sector_cap: number; label: string; basis: string;
}
export interface DigestRequest {
  goal_text: string; horizon: string; risk: string;
  monthly_amount: number | null; constraints: string;
}
export interface Digest {
  plan: DigestRequest;
  profile: string;
  framework: Framework;
  market_snapshot: Movers;
  sources: Source[];
  digest_md: string;
  mode: "llm" | "template";
  model: string | null;
  fallback_reason?: string;
  disclaimer: string;
}

export interface Quote { symbol: string; exchange: string | null; date: string | null; open: number | null; close: number | null; }
export interface RefreshResult { prices_added: number; price_date: string | null; news_added: number; errors: string[]; }

export const api = {
  pulse: () => get<Pulse>("/market/pulse"),
  movers: (limit = 6) => get<Movers>(`/markets/movers?limit=${limit}`),
  searchTickers: (q: string) => get<SearchHit[]>(`/tickers/search?q=${encodeURIComponent(q)}&limit=8`),
  tickerContext: (sym: string) => get<TickerContext>(`/ticker/${encodeURIComponent(sym)}/context`),
  quote: (sym: string) => get<Quote>(`/quote/${encodeURIComponent(sym)}`),
  digest: (req: DigestRequest) => post<Digest>("/digest", req),
  refresh: () => post<RefreshResult>("/market/refresh", {}),
};
