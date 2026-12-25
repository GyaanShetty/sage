import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { modelKeyStatus, refreshKeys } from "@/infrastructure/llm";
import { sendPush } from "@/infrastructure/push";
import { crowlerHealth } from "@/core/crowler/client";
import { lastBackup, lastDrill } from "./backup";
import { readClock, readRuns } from "./heartbeat";
import { JOBS } from "./jobs";
import {
  assess, assessJobs, headline, jobsLine, trackFaults,
  type JobLine, type OpenFaults, type PulseLine, type PulseState,
} from "./pulse";

/** Reading what ./pulse judges. Throws if the database does not answer: every
 *  line on the page would be a guess. */

export interface Pulse {
  at: string;
  state: PulseState;
  headline: string;
  lines: PulseLine[];
  jobs: JobLine[];
}

const CREDENTIALS: Record<string, string> = {
  google: "GOOGLE_OAUTH_CLIENT_ID", ticktick: "TICKTICK_CLIENT_ID", spotify: "SPOTIFY_CLIENT_ID", outlook: "OUTLOOK_CLIENT_ID",
};

export async function readPulse(now = new Date()): Promise<Pulse> {
  const [clock, runs, connections, devices, backup, drill, crowler] = await Promise.all([
    readClock(),
    readRuns(),
    db.from("Integration").select("provider, status, expiresAt, refreshToken").eq("userId", DEFAULT_USER_ID),
    db.from("Event").select("id", { count: "exact", head: true }).eq("userId", DEFAULT_USER_ID).eq("type", "push.subscription"),
    lastBackup().catch(() => null),
    lastDrill().catch(() => null),
    crowlerHealth(),
    refreshKeys().catch(() => {}),
  ]);
  if (connections.error) throw new Error(connections.error.message);

  const keys = modelKeyStatus();
  const jobs = assessJobs(JOBS, runs, now);
  const lines = assess({
    clock,
    // The token itself goes no further than this: whether there is one is all
    // the page needs to know.
    integrations: (connections.data ?? []).map((r) => ({
      provider: r.provider as string, status: r.status as string,
      expiresAt: (r.expiresAt as string | null) ?? null, renews: !!r.refreshToken,
    })),
    available: Object.entries(CREDENTIALS).filter(([, env]) => !!process.env[env]).map(([p]) => p),
    backup: {
      configured: !!process.env.BACKUP_REPO,
      takenAt: backup?.takenAt ?? null,
      rows: backup?.rows ?? null,
      error: runs.backup?.state === "failed" ? runs.backup.note ?? null : null,
      drill: drill && { ok: drill.ok, at: drill.at, problems: drill.problems },
    },
    ai: { keys: keys.length, healthy: keys.filter((k) => k.healthy).length },
    push: { configured: !!process.env.VAPID_PUBLIC_KEY && !!process.env.VAPID_PRIVATE_KEY, devices: devices.count ?? 0 },
    crowler,
  }, now);
  lines.push(jobsLine(jobs, now));

  const h = headline(lines);
  return { at: now.toISOString(), state: h.state, headline: h.text, lines, jobs };
}

const FAULTS = "ops.faults";

/** Tell his phone when something dies. Run on the clock, so it is also the one
 *  thing that cannot report the clock itself — the two daily crons do that. */
export async function runWatchdog(): Promise<{ down: number; told: number } | { skipped: string }> {
  const { lines } = await readPulse();
  const { data } = await db.from("Event").select("payload").eq("id", FAULTS).maybeSingle();
  const { announce, open } = trackFaults((data?.payload as { open?: OpenFaults })?.open ?? {}, lines);
  const down = lines.filter((l) => l.state === "down").length;

  if (announce.length) {
    const sent = await sendPush({
      title: announce.length === 1 ? `${announce[0].label}: ${announce[0].value.toLowerCase()}` : `${announce.length} things have stopped working`,
      body: announce.length === 1 ? announce[0].detail : announce.map((l) => `${l.label} ${l.value.toLowerCase()}`).join(" · "),
      tag: "pulse",
      url: "/pulse",
    });
    // Not recorded as told if nothing was there to hear it.
    if (sent === 0) return { skipped: `${down} down, and no device to tell` };
  }

  const { error } = await db.from("Event").upsert(
    { id: FAULTS, userId: DEFAULT_USER_ID, type: FAULTS, payload: { open } },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
  return { down, told: announce.length };
}
