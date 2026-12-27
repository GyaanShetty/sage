import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { trashRow } from "@/core/ops/trash";
import { getMarkets } from "@/infrastructure/markets";
import { fetchQuote } from "@/infrastructure/markets/quotes";
import { rupeeRates } from "@/infrastructure/markets/fx";
import { book, type Holding, type Mark, type Position, type Totals } from "./book";

export type { Holding, Position, Totals } from "./book";

const H_TYPE = "portfolio.holding";

export async function listHoldings(): Promise<Holding[]> {
  const { data } = await db
    .from("Event").select("id, payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", H_TYPE)
    .order("createdAt", { ascending: true }).limit(200);
  return (data ?? []).map((r) => ({ id: r.id as string, ...(r.payload as Omit<Holding, "id">) }));
}

export async function upsertHolding(h: Partial<Holding> & { id?: string }): Promise<string> {
  if (h.id) {
    const { data } = await db.from("Event").select("payload").eq("id", h.id).maybeSingle();
    const merged = { ...(data?.payload as object), ...h };
    delete (merged as { id?: string }).id;
    await db.from("Event").update({ payload: merged }).eq("id", h.id);
    return h.id;
  }
  const id = crypto.randomUUID();
  const payload = {
    symbol: (h.symbol ?? "").toUpperCase(), kind: h.kind ?? "crypto",
    qty: Number(h.qty) || 0, avgCost: Number(h.avgCost) || 0, thesis: h.thesis ?? null,
  };
  await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: H_TYPE, payload });
  return id;
}

export async function deleteHolding(id: string): Promise<void> {
  await trashRow("Event", id);
}

/**
 * Bulk-import holdings (e.g. from a CSV). Rows matching an existing symbol+kind
 * are merged (weighted-average cost); new symbols are inserted. Returns counts.
 */
export async function bulkImport(rows: Partial<Holding>[]): Promise<{ added: number; merged: number }> {
  const existing = await listHoldings();
  const bySym = new Map(existing.map((h) => [`${h.kind}:${h.symbol.toUpperCase()}`, h]));
  let added = 0;
  let merged = 0;
  for (const r of rows) {
    const symbol = (r.symbol ?? "").toUpperCase().trim();
    if (!symbol) continue;
    const kind: Holding["kind"] = r.kind === "stock" ? "stock" : "crypto";
    const qty = Number(r.qty) || 0;
    const avgCost = Number(r.avgCost) || 0;
    if (qty <= 0) continue;
    const prior = bySym.get(`${kind}:${symbol}`);
    if (prior) {
      // weighted-average the cost basis across the combined quantity
      const totalQty = prior.qty + qty;
      const newAvg = totalQty > 0 ? (prior.qty * prior.avgCost + qty * avgCost) / totalQty : avgCost;
      await upsertHolding({ id: prior.id, qty: totalQty, avgCost: newAvg });
      prior.qty = totalQty;
      prior.avgCost = newAvg;
      merged++;
    } else {
      const id = await upsertHolding({ symbol, kind, qty, avgCost, thesis: r.thesis ?? null });
      bySym.set(`${kind}:${symbol}`, { id, symbol, kind, qty, avgCost, thesis: r.thesis ?? null });
      added++;
    }
  }
  return { added, merged };
}

/** Every holding with its live price, and the total in rupees. */
export async function getPositions(): Promise<{ positions: Position[]; totals: Totals }> {
  const holdings = await listHoldings();
  const shares = [...new Set(holdings.filter((h) => h.kind === "stock").map((h) => h.symbol.toUpperCase()))];
  const [coins, quotes, rates] = await Promise.all([
    holdings.some((h) => h.kind === "crypto") ? getMarkets().catch(() => null) : null,
    Promise.all(shares.map((s) => fetchQuote(s))),
    rupeeRates(),
  ]);

  const marks = new Map<string, Mark>();
  for (const c of coins ?? []) marks.set(`crypto:${c.symbol.toUpperCase()}`, { price: c.price, changePct: c.change24h, currency: "USD" });
  // Keyed by what was asked for: the feed can answer under a different spelling.
  quotes.forEach((q, i) => { if (q) marks.set(`stock:${shares[i]}`, { price: q.price, changePct: q.changePct, currency: q.currency }); });
  return book(holdings, marks, rates);
}
