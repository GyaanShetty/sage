import { NextResponse } from "next/server";
import { isArea } from "@/core/life";
import { readHours, readLife, saveGoal } from "@/core/life/read";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const no = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET(req: Request) {
  const day = new URL(req.url).searchParams.get("day");
  if (day !== null && (!/^\d{4}-\d\d-\d\d$/.test(day) || !Number.isFinite(Date.parse(day)))) return no("Which day?", 400);
  try { return NextResponse.json({ ok: true, data: day ? await readHours(day) : await readLife() }); } catch (e) { return no(e, 503); }
}

/** What an area is for. Everything else on the page is saved where it lives. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || !isArea(b.area)) return no("Which area?", 400);
  try { await saveGoal(b.area, b); return NextResponse.json({ ok: true }); } catch (e) { return no(e); }
}
