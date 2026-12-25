import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import { TZ } from "@/lib/config";

/**
 * A pulse SAGE does not get from Vercel.
 *
 * The free plan allows two cron invocations a day. Everything time-sensitive
 * has been bent around that ceiling: reminders arrive at the next of two
 * ticks, price alerts were never evaluated at all, and "9pm" meant "whenever
 * 15:30 UTC comes round". No amount of care inside the app fixes a scheduler
 * that runs twice.
 *
 * So the schedule moves outside. Any minute-granularity caller — Supabase's
 * own pg_cron, a Cloudflare Worker, GitHub Actions, the app itself while
 * open — knocks, and this decides what is actually due. The caller carries no
 * schedule knowledge whatsoever, and the knocking is free.
 *
 * Three properties make that safe:
 *
 *   1. Every job records when it last ran, so cadence is enforced here rather
 *      than by the caller. Ten beats in ten seconds run the same work once.
 *   2. A job is claimed before it runs, by a write that only succeeds if
 *      nobody else claimed it first. Four callers can knock at the same
 *      second and one of them gets the work.
 *   3. The claim is saved before the work starts. It used to be saved once,
 *      after everything had finished, so a first beat with a dozen jobs due
 *      was killed by the platform before it recorded a thing — and the next
 *      beat, finding no record, started the same dozen again.
 */

const JOB_ROW = "ops.job";
const CLOCK_ROW = "ops.clock";

export type Outcome = "ok" | "failed" | "skipped";
export type JobState = Outcome | "running";

export interface Job {
  name: string;
  /** Minimum minutes between runs. */
  everyMin: number;
  /** Only run inside NSE hours (Mon-Fri, 09:15-15:30 IST). */
  marketHours?: boolean;
  /** Local hour range in which this job is allowed to run at all, [from, to). */
  hours?: [number, number];
  /**
   * A daily fallback cron may run it outside those hours.
   *
   * For work whose window is a preference — overnight research is better late
   * than never. Not for work whose window is its meaning: a summary of the day
   * written at breakfast is wrong however late it is running.
   */
  catchUp?: boolean;
  /** Do not start with less than this left in the beat. */
  needsMs?: number;
  /** Give up after this long, whatever is left in the beat. */
  maxMs?: number;
  run: () => Promise<unknown>;
}

/** What one job did last. Exactly one row per job, so this is also its status. */
export interface JobRun {
  job: string;
  at: string;
  state: JobState;
  by?: string;
  ms?: number;
  note?: string;
  /** The last time it actually worked, carried across failures. */
  okAt?: string | null;
}

/** Minutes past midnight, in his timezone. */
export function localMinutes(now = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(now);
  const h = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const m = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return h * 60 + m;
}

/** Weekday in his timezone, 0 = Sunday. */
export function localWeekday(now = new Date()): number {
  const name = new Intl.DateTimeFormat("en-US", { timeZone: TZ, weekday: "short" }).format(now);
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(name);
}

/**
 * NSE hours, with a margin either side.
 *
 * A little before the open and a little after the close is deliberate: a gap
 * up is news at 09:10, and the closing print matters at 15:35. Holidays are
 * not modelled — the quote simply does not move, and an alert on an unmoved
 * price does not fire.
 */
export function inMarketHours(now = new Date()): boolean {
  const day = localWeekday(now);
  if (day === 0 || day === 6) return false;
  const min = localMinutes(now);
  return min >= 9 * 60 && min <= 15 * 60 + 45;
}

/** How long a failure waits before another go, when its cadence is slower. */
export const RETRY_MIN = 30;
const SLACK_MIN = 0.25;

export function isDue(
  job: Pick<Job, "everyMin" | "marketHours" | "hours" | "catchUp">,
  lastRun: string | undefined,
  now = new Date(),
  opts: { failed?: boolean; catchUp?: boolean } = {},
): boolean {
  if (job.marketHours && !inMarketHours(now)) return false;
  if (job.hours && !(opts.catchUp && job.catchUp)) {
    const hour = Math.floor(localMinutes(now) / 60);
    const [from, to] = job.hours;
    if (hour < from || hour >= to) return false;
  }
  if (!lastRun) return true;
  const since = (now.getTime() - new Date(lastRun).getTime()) / 60_000;
  // A clock that has gone backwards (or a bad stored value) must not park a
  // job forever.
  if (!Number.isFinite(since) || since < 0) return true;
  // A scheduler that knocks every sixty seconds lands at 59.8 as often as at
  // 60.2. Without the slack, a one-minute job runs every other minute.
  return since + SLACK_MIN >= (opts.failed ? Math.min(job.everyMin, RETRY_MIN) : job.everyMin);
}

/** A claim nobody settled in this long belongs to a function that was killed. */
const DEAD_AFTER_MIN = 6;

export function effectiveState(run: Pick<JobRun, "state" | "at">, now = new Date()): JobState {
  if (run.state !== "running") return run.state;
  return now.getTime() - new Date(run.at).getTime() > DEAD_AFTER_MIN * 60_000 ? "failed" : "running";
}

/**
 * What a job's return value amounts to.
 *
 * Most of these functions report trouble by returning `{ ok: false }` rather
 * than throwing, which is right for the page that calls them and useless to a
 * scheduler that only watches for exceptions. A backup that has never once
 * succeeded looked exactly like one that always does.
 */
export function outcomeOf(result: unknown): { state: Outcome; note?: string } {
  if (!result || typeof result !== "object") return { state: "ok" };
  const r = result as Record<string, unknown>;

  if (r.skipped) return typeof r.skipped === "string" ? { state: "skipped", note: r.skipped } : { state: "ok" };
  if (r.ok === false) {
    return { state: "failed", note: String(r.error ?? r.reason ?? "reported a failure").slice(0, 240) };
  }

  const said = Object.entries(r)
    .filter(([k, v]) => k !== "ok" && ((typeof v === "number" && v !== 0) || (typeof v === "string" && v.length > 0 && v.length <= 60)))
    .slice(0, 4)
    .map(([k, v]) => `${k} ${v}`)
    .join(" · ");
  return said ? { state: "ok", note: said } : { state: "ok" };
}

/* ── who is keeping time ─────────────────────────────────────────────────── */

export interface ClockBeat { by: string; at: string }

export type ClockVerdict = "running" | "app-only" | "daily-only" | "stopped" | "never";

/** Callers that are not a clock: a browser tab, and the plan's two crons. */
const NOT_A_CLOCK = new Set(["app", "vercel", "hand"]);
export const CLOCK_FRESH_MIN = 15;

/**
 * Is anything actually driving this?
 *
 * An open tab knocking on its own door is worth having and is not the answer:
 * it stops the moment the laptop closes, which is precisely when a reminder is
 * needed. So it is reported as what it is instead of counting as health.
 */
export function clockState(beats: ClockBeat[], now = new Date()): {
  state: ClockVerdict; ageMin: number | null; by: string | null;
} {
  const aged = beats
    .map((b) => ({ by: b.by, ageMin: Math.round((now.getTime() - new Date(b.at).getTime()) / 60_000) }))
    .filter((b) => Number.isFinite(b.ageMin))
    .sort((a, b) => a.ageMin - b.ageMin);

  const outside = aged.find((b) => !NOT_A_CLOCK.has(b.by));
  if (outside && outside.ageMin < CLOCK_FRESH_MIN) return { state: "running", ...outside };

  const app = aged.find((b) => b.by === "app");
  if (app && app.ageMin < CLOCK_FRESH_MIN) return { state: "app-only", ...app };
  if (outside) return { state: "stopped", ...outside };

  const cron = aged.find((b) => b.by === "vercel");
  if (cron && cron.ageMin < 36 * 60) return { state: "daily-only", ...cron };
  return aged.length ? { state: "stopped", ...aged[0] } : { state: "never", ageMin: null, by: null };
}

/* ── the run itself ──────────────────────────────────────────────────────── */

export interface BeatResult {
  at: string;
  ran: { job: string; ms: number; state: Outcome; note?: string }[];
  /** Not due. */
  skipped: string[];
  /** Due, and left for the next beat because this one was out of time. */
  deferred: string[];
}

export interface RunStore {
  /** False when somebody else got there first. */
  claim: (name: string, at: string, prev: Pick<JobRun, "at" | "okAt"> | undefined) => Promise<boolean>;
  settle: (name: string, run: { at: string; state: Outcome; ms: number; note?: string }, prev: Pick<JobRun, "okAt"> | undefined) => Promise<void>;
}

/** Below this there is no point starting anything. */
const MIN_START_MS = 1_000;

async function attempt(job: Job, ms: number): Promise<{ state: Outcome; note?: string }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return outcomeOf(await Promise.race([
      job.run(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`gave up after ${Math.round(ms / 1000)}s`)), ms);
      }),
    ]));
  } catch (e) {
    return { state: "failed", note: String((e as Error)?.message ?? e).slice(0, 240) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Run everything that is due, in order, inside a budget.
 *
 * Jobs run in sequence and a failure never stops the ones behind it: one
 * broken job must not take the pulse with it. The order of the list is the
 * order the time gets spent, so what a short beat drops is the housekeeping.
 */
export async function runDue(
  jobs: Job[],
  last: Record<string, Pick<JobRun, "at" | "state" | "okAt"> | undefined>,
  store: RunStore,
  opts: { now?: Date; budgetMs?: number; catchUp?: boolean } = {},
): Promise<BeatResult> {
  const now = opts.now ?? new Date();
  const endsAt = Date.now() + (opts.budgetMs ?? 50_000);
  const result: BeatResult = { at: now.toISOString(), ran: [], skipped: [], deferred: [] };

  for (const job of jobs) {
    const prev = last[job.name];
    const failed = prev ? effectiveState(prev, now) === "failed" : false;
    if (!isDue(job, prev?.at, now, { failed, catchUp: opts.catchUp })) { result.skipped.push(job.name); continue; }

    const left = endsAt - Date.now();
    if (left < Math.max(MIN_START_MS, job.needsMs ?? 0)) { result.deferred.push(job.name); continue; }

    const at = now.toISOString();
    if (!(await store.claim(job.name, at, prev))) { result.skipped.push(job.name); continue; }

    const started = Date.now();
    const out = await attempt(job, Math.min(left, job.maxMs ?? Infinity));
    const ms = Date.now() - started;
    await store.settle(job.name, { at, ms, ...out }, prev);
    result.ran.push({ job: job.name, ms, ...out });
  }
  return result;
}

/* ── storage: one row per job, one per caller ────────────────────────────── */

const jobId = (name: string) => `${JOB_ROW}.${name}`;

/** Throws when the database does not answer — "no jobs have run" is a claim. */
export async function readRuns(): Promise<Record<string, JobRun>> {
  const { data, error } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", JOB_ROW).limit(200);
  if (error) throw new Error(error.message);
  const runs = (data ?? []).map((r) => r.payload as JobRun).filter((r) => r?.job && r.at);
  return Object.fromEntries(runs.map((r) => [r.job, r]));
}

export async function readClock(): Promise<ClockBeat[]> {
  const { data, error } = await db
    .from("Event").select("payload")
    .eq("userId", DEFAULT_USER_ID).eq("type", CLOCK_ROW).limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.payload as ClockBeat).filter((b) => b?.by && b.at);
}

async function stampClock(by: string, at: string): Promise<void> {
  await ensureDefaultUser();
  const { error } = await db.from("Event").upsert(
    { id: `${CLOCK_ROW}.${by}`, userId: DEFAULT_USER_ID, type: CLOCK_ROW, payload: { by, at } },
    { onConflict: "id" },
  );
  if (error) throw new Error(error.message);
}

function dbStore(by: string): RunStore {
  return {
    async claim(name, at, prev) {
      const payload: JobRun = { job: name, at, by, state: "running", okAt: prev?.okAt ?? null };
      if (!prev) {
        // The id is fixed, so a second claimant hits the primary key.
        const { error } = await db.from("Event")
          .insert({ id: jobId(name), userId: DEFAULT_USER_ID, type: JOB_ROW, payload });
        return !error;
      }
      // Only if the row still says what we read. Whoever writes first wins.
      const { data, error } = await db.from("Event").update({ payload })
        .eq("id", jobId(name)).eq("payload->>at", prev.at).select("id");
      return !error && (data?.length ?? 0) > 0;
    },
    async settle(name, run, prev) {
      const okAt = run.state === "ok" ? run.at : prev?.okAt ?? null;
      const payload: JobRun = { job: name, by, okAt, ...run };
      const { error } = await db.from("Event").update({ payload }).eq("id", jobId(name));
      if (error) console.error(`[beat] could not record ${name}:`, error.message);
    },
  };
}

export async function beat(
  jobs: Job[],
  opts: { by: string; now?: Date; budgetMs?: number; catchUp?: boolean },
): Promise<BeatResult> {
  const now = opts.now ?? new Date();
  await stampClock(opts.by, now.toISOString());
  return runDue(jobs, await readRuns(), dbStore(opts.by), { ...opts, now });
}

/** One job, now, because he asked — cadence and hours do not apply. */
export async function runOne(job: Job, by = "hand", budgetMs = 50_000): Promise<BeatResult["ran"][number] | null> {
  await ensureDefaultUser();
  const prev = (await readRuns())[job.name];
  const always: Job = { ...job, everyMin: 0, hours: undefined, marketHours: false, needsMs: 0 };
  const result = await runDue([always], { [job.name]: prev }, dbStore(by), { budgetMs });
  return result.ran[0] ?? null;
}
