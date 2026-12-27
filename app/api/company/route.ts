import { NextResponse } from "next/server";
import { z } from "zod";
import { bareSymbol, isSymbol } from "@/core/crowler";
import { read, together } from "@/core/stocks/read";
import { listWatched, setWatched } from "@/core/stocks/watch";
import { fetchCandles, NIFTY, onNse } from "@/infrastructure/markets/candles";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

/** One company's five years, several on one scale, or the ones being watched. */
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  try {
    const against = p.get("against");
    if (against) {
      const names = [...new Set(against.split(",").map(bareSymbol))].filter(isSymbol).slice(0, 4);
      const range = p.get("range") === "5y" ? "5y" : p.get("range") === "6mo" ? "6mo" : "1y";
      const got = await Promise.all([...names, NIFTY].map((s) => fetchCandles(onNse(s), range, "1d")));
      const sets = got.flatMap((h, i) => (h ? [{ symbol: i < names.length ? names[i] : "Nifty 50", c: h.candles }] : []));
      return NextResponse.json({ ok: true, data: { lines: together(sets), read: sets.map((s) => ({ symbol: s.symbol, ...read(s.c) })) } });
    }
    const symbol = p.get("symbol");
    if (symbol === null) return NextResponse.json({ ok: true, data: await listWatched() });
    // An index has a caret, and the averages bench asks for one.
    const s = /^\^[A-Z]{2,12}$/.test(symbol) ? symbol : bareSymbol(symbol);
    if (!s.startsWith("^") && !isSymbol(s)) return bad("That is not an NSE symbol.");
    const [own, market] = await Promise.all([fetchCandles(onNse(s), "5y", "1d"), fetchCandles(NIFTY, "5y", "1d")]);
    if (!own) return bad(`No price history for ${s} just now.`, 502);
    return NextResponse.json({ ok: true, data: { symbol: s, name: own.name, candles: own.candles, read: read(own.candles, market?.candles ?? []) } });
  } catch (e) { return bad((e as Error).message, 500); }
}

const body = z.object({ symbol: z.string().max(25), on: z.boolean(), why: z.string().max(200).optional() });

export async function POST(req: Request) {
  const b = body.safeParse(await req.json().catch(() => null));
  if (!b.success || !isSymbol(bareSymbol(b.data.symbol))) return bad("That is not an NSE symbol.");
  try { await setWatched(bareSymbol(b.data.symbol), b.data.on, b.data.why); return NextResponse.json({ ok: true }); } catch (e) { return bad((e as Error).message, 500); }
}
