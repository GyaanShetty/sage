import { NextResponse } from "next/server";
import { beat } from "@/core/ops/heartbeat";
import { JOBS } from "@/core/ops/jobs";
import { machineAuth } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

const BUDGET_MS = 280_000;

/**
 * The evening floor: 15:30 UTC, 21:00 IST.
 *
 * Separate from the morning cron because the hour is the point. The learning
 * log, the day's close, the Sunday review and the evening nudges all have
 * windows that only this tick falls inside; for months it ran two of the five
 * and the morning cron was asked, daily and pointlessly, for the rest.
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
