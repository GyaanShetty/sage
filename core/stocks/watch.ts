import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { fetchQuote } from "@/infrastructure/markets/quotes";
import { fetchCandles, onNse } from "@/infrastructure/markets/candles";

/** Companies being watched: what it cost on the day, and why it was worth watching. */

const TYPE = "stock.watch";
export interface Watched { id: string; symbol: string; why: string; from: number | null; at: string; price: number | null; day: number | null; since: number | null }

export async function listWatched(): Promise<Watched[]> {
  const { data, error } = await db.from("Event").select("id, payload").eq("userId", DEFAULT_USER_ID).eq("type", TYPE).order("createdAt", { ascending: false }).limit(60);
  if (error) throw new Error(error.message);
  const rows = (data ?? []).map((r) => ({ id: r.id as string, ...(r.payload as { symbol: string; why?: string; from?: number | null; at: string }) }));
  const now = await Promise.all(rows.map((r) => fetchQuote(onNse(r.symbol))));
  return rows.map((r, i) => ({
    id: r.id, symbol: r.symbol, why: r.why ?? "", from: r.from ?? null, at: r.at, price: now[i]?.price ?? null, day: now[i]?.changePct ?? null,
    since: r.from && now[i] ? (now[i].price / r.from - 1) * 100 : null,
  }));
}

/** On the list or off it. One row per company, so asking twice is harmless. */
export async function setWatched(symbol: string, on: boolean, why = ""): Promise<void> {
  const id = `${TYPE}.${symbol}`;
  if (!on) { await db.from("Event").delete().eq("id", id).eq("userId", DEFAULT_USER_ID); return; }
  // A quote can be missing for a minute. Five years of prices missing as well
  // means there is no such company, and watching nothing helps nobody.
  const from = (await fetchQuote(onNse(symbol)))?.price ?? (await fetchCandles(onNse(symbol), "5y", "1d"))?.candles.at(-1)?.c;
  if (from === undefined) throw new Error(`No price for ${symbol} on the NSE.`);
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert(
    { id, userId: DEFAULT_USER_ID, type: TYPE, payload: { symbol, why: why.trim().slice(0, 200), from, at: new Date().toISOString() } },
    { onConflict: "id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
}
