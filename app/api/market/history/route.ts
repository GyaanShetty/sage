import { NextResponse } from "next/server";
import { fetchCandles } from "@/infrastructure/markets/candles";

/**
 * One symbol's price history, for the detail chart behind a market row.
 *
 * A 28-point sparkline is enough to say "up today" and not enough to answer
 * "up from where?", which is the question a row you can click is implicitly
 * promising to answer.
 */

export interface Series {
  symbol: string;
  name: string;
  currency: string;
  range: string;
  /** Closes, oldest first, nulls dropped. */
  points: { t: number; v: number }[];
  high: number;
  low: number;
  first: number;
  last: number;
}

/** Yahoo's own range/interval pairs. An interval too fine for a range is refused. */
const WINDOWS: Record<string, string> = { "1d": "5m", "5d": "30m", "1mo": "1d", "6mo": "1d", "1y": "1d", "5y": "1wk" };

export async function GET(req: Request) {
  const url = new URL(req.url);
  const symbol = url.searchParams.get("symbol")?.trim();
  const range = url.searchParams.get("range") ?? "1mo";
  if (!symbol) return NextResponse.json({ ok: false, error: "symbol required" }, { status: 400 });
  if (!WINDOWS[range]) return NextResponse.json({ ok: false, error: `range must be one of ${Object.keys(WINDOWS).join(", ")}` }, { status: 400 });

  const h = await fetchCandles(symbol, range, WINDOWS[range]);
  if (!h) return NextResponse.json({ ok: false, error: "Couldn't reach the price feed for that symbol." }, { status: 502 });
  const points = h.candles.map((c) => ({ t: c.t, v: c.c })), values = points.map((p) => p.v);
  const data: Series = {
    symbol: h.symbol, name: h.name, currency: h.currency, range, points,
    high: Math.max(...values), low: Math.min(...values), first: values[0], last: values[values.length - 1],
  };
  return NextResponse.json({ ok: true, data });
}
