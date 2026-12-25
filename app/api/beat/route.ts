import { NextResponse } from "next/server";
import { beat } from "@/core/ops/heartbeat";
import { JOBS } from "@/core/ops/jobs";
import { machineAuth } from "@/lib/security";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Stop before the platform does, so the reply still says what ran. */
const BUDGET_MS = 50_000;

/**
 * Who is knocking, for the Pulse page.
 *
 * `?by=` when the caller can add one, otherwise its user agent. Only ever used
 * as a label on a row, so it is trimmed to something that can be one.
 */
function caller(req: Request): string {
  const by = new URL(req.url).searchParams.get("by")?.toLowerCase().replace(/[^a-z-]/g, "").slice(0, 24);
  if (by && by !== "app" && by !== "vercel" && by !== "hand") return by;
  const agent = req.headers.get("user-agent") ?? "";
  if (/^pg_net/i.test(agent)) return "supabase";
  if (/^SAGE-heartbeat/i.test(agent)) return "worker";
  return "scheduler";
}

/**
 * The heartbeat endpoint.
 *
 * Safe and cheap to call every minute: on a quiet minute it is one read of the
 * job table, one stamp to say it was called, and the reminder check. The
 * caller knows no schedule at all. It knocks; core/ops/jobs.ts and
 * core/ops/heartbeat.ts decide.
 *
 * It does real work and sends notifications, so it is not open. It accepts the
 * same CRON_SECRET the Vercel crons use, by header or query — a query
 * parameter because some free schedulers cannot set headers, and a secret in a
 * URL that only he and the scheduler hold is the lesser evil against not being
 * able to schedule at all.
 */
export async function GET(req: Request) {
  if (!machineAuth(req)) return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });

  try {
    const result = await beat(JOBS, { by: caller(req), budgetMs: BUDGET_MS });
    return NextResponse.json({ ok: true, data: result });
  } catch (e) {
    // A beat that cannot read the job table must not answer 200. Every caller
    // treats that as "SAGE is being driven", and it is not.
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 503 });
  }
}

/** POST behaves identically — some schedulers only send POST. */
export const POST = GET;
