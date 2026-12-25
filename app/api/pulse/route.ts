import { NextResponse, type NextRequest } from "next/server";
import { beat, clockState, readClock, runOne } from "@/core/ops/heartbeat";
import { JOBS } from "@/core/ops/jobs";
import { readPulse } from "@/core/ops/pulse-read";
import { drillBackup } from "@/core/ops/backup";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** What is alive. Behind the session, unlike /api/beat. */
export async function GET() {
  try {
    return NextResponse.json({ ok: true, data: await readPulse() });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message.slice(0, 200) }, { status: 503 });
  }
}

/**
 * Three things a person can ask for.
 *
 *   beat   the open app keeping time, for when nothing outside does
 *   run    one job, now
 *   drill  fetch the last backup back and check it would restore
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { action?: string; job?: string } | null;

  try {
    if (body?.action === "beat") {
      // A real clock is already doing this, and better.
      if (clockState(await readClock()).state === "running") {
        return NextResponse.json({ ok: true, data: { idle: true } });
      }
      return NextResponse.json({ ok: true, data: await beat(JOBS, { by: "app", budgetMs: 45_000 }) });
    }

    if (body?.action === "run") {
      const job = JOBS.find((j) => j.name === body.job);
      if (!job) return NextResponse.json({ ok: false, error: "No such job." }, { status: 404 });
      const ran = await runOne(job, "hand", 50_000);
      return ran
        ? NextResponse.json({ ok: true, data: ran })
        : NextResponse.json({ ok: false, error: "Something else is already running it." }, { status: 409 });
    }

    if (body?.action === "drill") {
      const drill = await drillBackup();
      return "at" in drill
        ? NextResponse.json({ ok: true, data: drill })
        : NextResponse.json({ ok: false, error: drill.error }, { status: 409 });
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message.slice(0, 200) }, { status: 503 });
  }
  return NextResponse.json({ ok: false, error: "action must be beat, run or drill" }, { status: 400 });
}
