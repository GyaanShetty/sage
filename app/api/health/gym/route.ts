import { NextResponse } from "next/server";
import { readGym, saveToday, tidyLog } from "@/core/health/gym";

export const dynamic = "force-dynamic";
const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** Every session with what was lifted in it. */
export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readGym() }); } catch (e) { return no(e, 503); }
}

/** Today's sets as they now stand. An empty list takes the session back. */
export async function PUT(req: Request) {
  const log = tidyLog(((await req.json().catch(() => null)) as { log?: unknown } | null)?.log);
  if (!log) return no("That is not a list of sets", 400);
  try { await saveToday(log); return NextResponse.json({ ok: true }); } catch (e) { return no(e, 500); }
}
