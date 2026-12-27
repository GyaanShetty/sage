import { proxyFetch } from "@/infrastructure/http/fetch";

export interface Coin {
  symbol: string;
  name: string;
  price: number;
  change24h: number;
  spark: number[];
}

const IDS = ["bitcoin", "ethereum", "solana", "chainlink"];

const FRESH_MS = 60_000;
const STALE_MS = 6 * 3600_000;
const held = new Map<string, { at: number; coins: Coin[] }>();
const asking = new Map<string, Promise<Coin[] | null>>();

/**
 * Crypto prices and 7d sparklines from CoinGecko (free, no key).
 *
 * The free tier allows a handful of calls a minute and one page asks from three
 * places. A price is kept for a minute, callers at the same moment share one
 * request, and when it refuses, the last answer stands in for up to six hours.
 */
export async function getMarkets(ids?: string[]): Promise<Coin[] | null> {
  const list = [...new Set(ids?.length ? ids : IDS)].sort();
  const key = list.join(",");
  const had = held.get(key);
  if (had && Date.now() - had.at < FRESH_MS) return had.coins;
  const going = asking.get(key) ?? fetchMarkets(list).finally(() => asking.delete(key));
  asking.set(key, going);
  const coins = await going;
  if (coins) { held.set(key, { at: Date.now(), coins }); return coins; }
  return had && Date.now() - had.at < STALE_MS ? had.coins : null;
}

async function fetchMarkets(list: string[]): Promise<Coin[] | null> {
  try {
    const url =
      `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${list.join(",")}` +
      `&order=market_cap_desc&sparkline=true&price_change_percentage=24h`;
    const res = await proxyFetch(url, { signal: AbortSignal.timeout(9000), headers: { accept: "application/json" } });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      symbol: string;
      name: string;
      current_price: number;
      price_change_percentage_24h: number;
      sparkline_in_7d: { price: number[] };
    }[];
    return data.map((c) => ({
      symbol: c.symbol.toUpperCase(),
      name: c.name,
      price: c.current_price,
      change24h: c.price_change_percentage_24h ?? 0,
      // downsample sparkline to ~28 points
      spark: (c.sparkline_in_7d?.price ?? []).filter((_, i) => i % 6 === 0).slice(-28),
    }));
  } catch {
    return null;
  }
}

export interface Stock {
  symbol: string;
  price: number;
  /** Percent move on the day. */
  change: number;
  /** ISO code. A .BSE or .NS listing is quoted in rupees, not dollars. */
  currency: "INR" | "USD";
}

/**
 * Stock quotes via Alpha Vantage (free tier: 25 req/day — keep the list small,
 * cache aggressively upstream). Symbols default to a few majors + Indian .BSE.
 */
export async function getStocks(): Promise<Stock[] | null> {
  const key = process.env.ALPHAVANTAGE_KEY;
  if (!key) return null;
  const symbols = (process.env.SAGE_STOCKS ?? "RELIANCE.BSE,TCS.BSE,NVDA").split(",").map((s) => s.trim());
  const out: Stock[] = [];
  for (const symbol of symbols) {
    try {
      const res = await proxyFetch(
        `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${key}`,
        { signal: AbortSignal.timeout(9000) },
      );
      if (!res.ok) continue;
      const j = (await res.json()) as { "Global Quote"?: Record<string, string> };
      const q = j["Global Quote"];
      if (!q || !q["05. price"]) continue;
      out.push({
        symbol: symbol.replace(/\.(BSE|NS)$/, ""),
        price: parseFloat(q["05. price"]),
        change: parseFloat((q["10. change percent"] ?? "0").replace("%", "")),
        // The quote carries no currency, and the suffix is the only thing
        // that says which one it is. Without this a Bombay listing rendered
        // as "$1,219" — the right number against the wrong symbol, which is
        // worse than no number.
        currency: /\.(BSE|NS)$/.test(symbol) ? "INR" : "USD",
      });
    } catch {
      /* skip */
    }
  }
  return out.length ? out : null;
}
