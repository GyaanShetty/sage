import { NextResponse } from "next/server";
import { readGym, saveDay, tidyLog, tidyMore, trainedOn } from "@/core/health/gym";

export const dynamic = "force-dynamic";
const no = (e: unknown, status: number) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

/** Every session with what was lifted in it. */
export async function GET() {
  try { return NextResponse.json({ ok: true, data: await readGym() }); } catch (e) { return no(e, 503); }
}

/** A day's sets as they now stand, today's unless it says which. An empty list takes the session back. */
export async function PUT(req: Request) {
  const b = (await req.json().catch(() => null)) as { log?: unknown; day?: unknown; had?: unknown } | null, log = tidyLog(b?.log), day = trainedOn(b?.day);
  if (!log) return no("That is not a list of sets", 400);
  if (!day) return no("That is not a day you could have trained on", 400);
  const had = Array.isArray(b?.had) ? b.had.filter((x): x is string => typeof x === "string").slice(0, 400) : undefined;
  try { await saveDay(day, log, tidyMore(b), had); return NextResponse.json({ ok: true }); } catch (e) { return no(e, 500); }
}
