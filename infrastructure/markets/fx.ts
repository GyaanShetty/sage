import { proxyFetch } from "@/infrastructure/http/fetch";

/** What one unit of each currency is worth in rupees. */
export type RupeeRates = Record<string, number>;

const TTL = 6 * 3600 * 1000;
let cache: { at: number; rates: RupeeRates } | null = null;

/**
 * Rupees per unit of each currency SAGE meets. European Central Bank rates by
 * way of Frankfurter: free, no key, updated once a day, so six hours is fresh.
 *
 * Always holds INR. When the source is down it returns the last rates it had,
 * and with none of those, INR alone: a caller can then see that a dollar has no
 * rate, which is a different thing from a dollar being worth one rupee.
 */
export async function rupeeRates(): Promise<RupeeRates> {
  if (cache && Date.now() - cache.at < TTL) return cache.rates;
  try {
    const res = await proxyFetch("https://api.frankfurter.dev/v1/latest?base=INR&symbols=USD,EUR,GBP,JPY", {
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) throw new Error(String(res.status));
    const j = (await res.json()) as { rates?: Record<string, number> };
    const rates: RupeeRates = { INR: 1 };
    // The source answers in foreign units per rupee; everything here wants the other way up.
    for (const [code, v] of Object.entries(j.rates ?? {})) if (v > 0) rates[code] = 1 / v;
    if (!rates.USD) throw new Error("no dollar rate");
    // London quotes shares in pence, which the price feed labels GBp.
    if (rates.GBP) rates.GBp = rates.GBP / 100;
    cache = { at: Date.now(), rates };
    return rates;
  } catch {
    return cache?.rates ?? { INR: 1 };
  }
}
