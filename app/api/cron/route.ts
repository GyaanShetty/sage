import { NextResponse } from "next/server";
import { beat } from "@/core/ops/heartbeat";
import { JOBS } from "@/core/ops/jobs";
import { machineAuth } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/**
 * The platform kills this function at `maxDuration`. We stop before that, on
 * purpose, with 20 seconds to spare — because a tick that ends itself can say
 * what it managed to do, and a tick the platform kills cannot say anything.
 */
const BUDGET_MS = 280_000;

/**
 * The morning floor: 03:00 UTC, 08:30 IST.
 *
 * Vercel's free plan gives two of these a day. When the heartbeat is running
 * there is almost nothing left for it to do, because everything it would have
 * run has a fresh last-run already. When the heartbeat is not running it is
 * most of what keeps SAGE alive, so it is allowed to catch up on the overnight
 * work — `catchUp` — that nothing did overnight.
 *
 * It used to hold its own list of steps. See core/ops/jobs.ts for how that
 * went.
 */
export async function GET(req: Request) {
  if (!machineAuth(req)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const result = await beat(JOBS, { by: "vercel", catchUp: true, budgetMs: BUDGET_MS });
    return NextResponse.json({ ok: true, data: result });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 });
  }
}
