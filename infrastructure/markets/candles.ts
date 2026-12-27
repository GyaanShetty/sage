import { proxyFetch } from "@/infrastructure/http/fetch";
import type { Candle } from "@/core/stocks/read";

/** Price histories from Yahoo's free chart endpoint. Keyless; NSE is `.NS`, the Nifty is `^NSEI`. */

export interface History { symbol: string; name: string; currency: string; candles: Candle[] }

const cache = new Map<string, { at: number; h: History | null }>();
const KEEP = 5 * 60_000, KEEP_DAILY = 60 * 60_000, MOST = 160;

/** Null when it could not be had. The last good copy is served over a failure. */
export async function fetchCandles(symbol: string, range: string, interval: string): Promise<History | null> {
  const key = `${symbol}|${range}|${interval}`, hit = cache.get(key);
  const ttl = interval === "1d" || interval === "1wk" ? KEEP_DAILY : KEEP;
  if (hit && Date.now() - hit.at < ttl) return hit.h;
  try {
    const res = await proxyFetch(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`,
      { signal: AbortSignal.timeout(9000), headers: { "user-agent": "Mozilla/5.0" } },
    );
    if (!res.ok) throw new Error(String(res.status));
    const j = (await res.json()) as { chart?: { result?: {
      meta?: { currency?: string; shortName?: string; longName?: string; symbol?: string };
      timestamp?: number[];
      indicators?: { quote?: Partial<Record<"open" | "high" | "low" | "close" | "volume", (number | null)[]>>[]; adjclose?: { adjclose?: (number | null)[] }[] };
    }[] } };
    const r = j.chart?.result?.[0], q = r?.indicators?.quote?.[0];
    const candles = (r?.timestamp ?? []).flatMap((t, i): Candle[] => {
      const c = q?.close?.[i];
      // A missing bar is a holiday, not a zero.
      if (typeof c !== "number" || c <= 0) return [];
      const o = q?.open?.[i] || c, h = q?.high?.[i] || Math.max(o, c), l = q?.low?.[i] || Math.min(o, c);
      return [{ t: t * 1000, o, h: Math.max(h, o, c), l: Math.min(l, o, c), c, v: q?.volume?.[i] ?? 0 }];
    });
    if (candles.length < 2) throw new Error("no data");
    const h: History = { symbol: r?.meta?.symbol ?? symbol, name: r?.meta?.longName ?? r?.meta?.shortName ?? symbol, currency: r?.meta?.currency ?? "", candles };
    if (cache.size >= MOST) cache.delete(cache.keys().next().value!);
    cache.set(key, { at: Date.now(), h });
    return h;
  } catch {
    cache.set(key, { at: Date.now() - ttl + 60_000, h: hit?.h ?? null });
    return hit?.h ?? null;
  }
}

/** An NSE symbol as Yahoo writes it. */
export const onNse = (symbol: string): string => (/^\^|\.(NS|BO)$/.test(symbol) ? symbol : `${symbol}.NS`);
export const NIFTY = "^NSEI";
