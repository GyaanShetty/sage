import { NextResponse } from "next/server";
import { proxyFetch } from "@/infrastructure/http/fetch";
import { rupeeRates } from "@/infrastructure/markets/fx";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

interface Candle { day: string; close: number }

async function series(symbol: string, range: string): Promise<{ candles: Candle[]; currency: string }> {
  const res = await proxyFetch(
    `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}`,
    { signal: AbortSignal.timeout(9000), headers: { "user-agent": "Mozilla/5.0" } },
  );
  if (!res.ok) throw new Error(`quote ${res.status}`);
  const j = (await res.json()) as {
    chart?: { result?: { meta?: { currency?: string }; timestamp?: number[]; indicators?: { quote?: { close?: (number | null)[] }[] } }[] };
  };
  const r = j.chart?.result?.[0];
  const ts = r?.timestamp ?? [];
  const closes = r?.indicators?.quote?.[0]?.close ?? [];
  const candles = ts
    .map((t, i) => ({ day: new Date(t * 1000).toISOString().slice(0, 10), close: closes[i] }))
    .filter((c): c is Candle => typeof c.close === "number");
  return { candles, currency: r?.meta?.currency ?? "USD" };
}

/**
 * "What if I'd bought X of SYMBOL N months ago?" — prices the hypothetical
 * against real history and returns the growth curve plus the headline numbers.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const symbol = (url.searchParams.get("symbol") ?? "").trim();
  const amount = Number(url.searchParams.get("amount")) || 0;
  const range = url.searchParams.get("range") ?? "1y";
  if (!symbol || amount <= 0) {
    return NextResponse.json({ ok: false, error: "symbol and amount required" }, { status: 400 });
  }

  let candles: Candle[];
  let currency: string;
  const rates = await rupeeRates();
  try {
    ({ candles, currency } = await series(symbol, ["1mo", "3mo", "6mo", "1y", "2y", "5y"].includes(range) ? range : "1y"));
  } catch {
    return NextResponse.json({ ok: false, error: `Couldn't price ${symbol.toUpperCase()}.` }, { status: 400 });
  }
  if (candles.length < 2) {
    return NextResponse.json({ ok: false, error: `Not enough history for ${symbol.toUpperCase()}.` }, { status: 400 });
  }

  const entry = candles[0];
  const exit = candles[candles.length - 1];
  // The amount is rupees. The growth is the same in any currency, but the number
  // of shares it buys is not.
  const rate = rates[currency] ?? null;
  const units = rate ? amount / (entry.close * rate) : null;
  const finalValue = amount * (exit.close / entry.close);
  const pnl = finalValue - amount;
  const pnlPct = (pnl / amount) * 100;

  // peak/trough of the hypothetical position along the way
  let peak = candles[0].close;
  let maxDd = 0;
  for (const c of candles) {
    if (c.close > peak) peak = c.close;
    maxDd = Math.min(maxDd, (c.close - peak) / peak);
  }
  const best = candles.reduce((a, c) => (c.close > a.close ? c : a), candles[0]);

  return NextResponse.json({
    ok: true,
    data: {
      symbol: symbol.toUpperCase(),
      range,
      amount,
      units,
      currency,
      entryPrice: entry.close,
      entryDay: entry.day,
      exitPrice: exit.close,
      exitDay: exit.day,
      finalValue,
      pnl,
      pnlPct,
      maxDrawdownPct: maxDd * 100,
      peakValue: amount * (best.close / entry.close),
      peakDay: best.day,
      curve: candles.map((c) => ({ day: c.day, value: amount * (c.close / entry.close) })),
    },
  });
}
