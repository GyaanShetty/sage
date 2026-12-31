import { NextResponse } from "next/server";
import { aDrink, drink, saveWaterSet } from "@/core/health/now";

const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });
/** A drink. DELETE /api/health?report=<id> takes it back. */
export async function POST(req: Request) {
  const ml = aDrink(((await req.json().catch(() => null)) as { ml?: unknown } | null)?.ml);
  if (!ml) return no("A drink is 30 ml to 3 litres.", 400);
  try { return NextResponse.json({ ok: true, data: { id: await drink(ml), ml } }); } catch (e) { return no((e as Error).message, 500); }
}
/** The goal, the hours, the cups and the reminder. */
export async function PUT(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null, goal = b?.goal === undefined ? undefined : Math.round(Number(b.goal));
  if (!b || (goal !== undefined && !(goal >= 500 && goal <= 6000))) return no("A goal is half a litre to six litres.", 400);
  try { await saveWaterSet(b, goal); return NextResponse.json({ ok: true }); } catch (e) { return no((e as Error).message, 500); }
}
