import { NextResponse } from "next/server";
import { z } from "zod";
import { bareSymbol, isSymbol } from "@/core/crowler";
import { dealBlind, readAccount, readProgress, saveCheck, saveGuess, startAgain, trade } from "@/core/school/store";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const answer = async (work: Promise<unknown>) => {
  try { return NextResponse.json({ ok: true, data: await work }); } catch (e) { return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 }); }
};
const bad = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

export async function GET(req: Request) {
  const view = new URL(req.url).searchParams.get("view");
  if (view === "account") return answer(readAccount());
  if (view === "blind") {
    const b = await dealBlind().catch(() => null);
    return b ? NextResponse.json({ ok: true, data: b }) : bad("The price feed did not answer.", 502);
  }
  return answer(readProgress());
}

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("check"), lesson: z.string().max(40), right: z.number().int().min(0).max(10) }),
  z.object({ action: z.literal("guess"), symbol: z.string().max(25), from: z.string().regex(/^\d{4}-\d\d-\d\d$/), up: z.boolean(), sure: z.number().min(0.5).max(1), move: z.number().min(-100).max(2000) }),
  z.object({ action: z.literal("trade"), side: z.enum(["buy", "sell"]), symbol: z.string().max(25), qty: z.number(), why: z.string().max(400) }),
  z.object({ action: z.literal("again") }),
]);

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid");
  const b = parsed.data;
  if (b.action === "check") return answer(saveCheck(b.lesson, b.right));
  if (b.action === "guess") return answer(saveGuess({ symbol: b.symbol, from: b.from, up: b.up, sure: b.sure, move: b.move }));
  if (b.action === "again") return answer(startAgain());
  const symbol = bareSymbol(b.symbol);
  if (!isSymbol(symbol)) return bad("That is not an NSE symbol.");
  try {
    const r = await trade({ side: b.side, symbol, qty: b.qty, why: b.why });
    return r.ok ? NextResponse.json({ ok: true, data: r }) : bad(r.error, 422);
  } catch (e) { return bad((e as Error).message, 500); }
}
