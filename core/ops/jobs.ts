import type { Job } from "./heartbeat";

/**
 * Everything SAGE does on a schedule, in one list.
 *
 * There used to be three: this one for the heartbeat, another inside the
 * morning cron, a third inside the evening one. They drifted. The daily digest
 * refuses to run before nine at night and lived only in the cron that fires at
 * half past eight in the morning, so it stopped being written and nothing
 * noticed; the evening notifications were in the same position from the day
 * they were added.
 *
 * So there is one list, and three things that knock on it. A caller brings a
 * time budget and says whether it is a fallback. What is due is decided by
 * core/ops/heartbeat.ts.
 *
 * ── The order is the design ────────────────────────────────────────────────
 *
 * It is the order the time budget is spent in. Reminders are first because
 * they are the only thing here with a deadline; pruning is last because it
 * loses nothing by waiting for the next beat.
 *
 * Cadences are chosen against what the work costs. Reminders are pure database
 * and run every minute, because a reminder delivered five minutes late is not
 * a reminder. Anything that spends model quota or a rate-limited third-party
 * API is deliberately slower.
 *
 * Imports are inside each job: this module is loaded once a minute by
 * something that usually needs one of them.
 */

export interface ScheduledJob extends Job {
  /** What it is, in words, for the Pulse page. */
  label: string;
}

const DAILY = 60 * 20; // twenty hours, so a run that drifts later never skips a day

export const JOBS: ScheduledJob[] = [
  {
    name: "reminders",
    label: "Deliver reminders",
    everyMin: 1,
    maxMs: 20_000,
    run: async () => {
      const { fireDueReminders } = await import("@/core/reminders/fire");
      return { fired: (await fireDueReminders()).length };
    },
  },
  {
    // Prep nudges for anything newly in the calendar. Quarter-hourly is
    // plenty: the nudge itself is 15 minutes ahead of the event.
    name: "prep",
    label: "Prep nudges from the calendar",
    everyMin: 15,
    maxMs: 20_000,
    run: async () => {
      const { syncEventReminders } = await import("@/core/reminders/prep");
      return { created: (await syncEventReminders()).created };
    },
  },
  {
    // User-scheduled automations. Their own due-time check is inside; this
    // just gives them a chance to notice more than twice a day.
    name: "automations",
    label: "Your automations",
    everyMin: 5,
    maxMs: 40_000,
    run: async () => {
      const { runDueAutomations } = await import("@/core/automation/run");
      return { ran: await runDueAutomations() };
    },
  },
  {
    // Market hours only — a quote does not move at 3am, so checking then
    // spends a rate-limited API on nothing.
    name: "alerts",
    label: "Price alerts",
    everyMin: 10,
    marketHours: true,
    maxMs: 20_000,
    run: async () => {
      const { evaluateAlerts } = await import("@/core/portfolio/alerts");
      const r = await evaluateAlerts();
      return { checked: r.checked, fired: r.fired.length };
    },
  },
  {
    // "Your four o'clock starts in half an hour, and it's raining." The window
    // it looks in is 45 minutes wide, so from a daily cron it had to be lucky.
    name: "anticipate",
    label: "Heads-up before events",
    everyMin: 10,
    maxMs: 20_000,
    run: async () => {
      const { runAnticipation } = await import("@/core/anticipate/engine");
      return { warned: await runAnticipation() };
    },
  },
  {
    /*
     * Keep the two task lists honest.
     *
     * Five minutes, not one: this walks every TickTick project and rewrites
     * links, which is far more work than a reminder check and nowhere near as
     * urgent. A task ticked off on his phone showing as open in SAGE for a few
     * minutes is fine; the failure that mattered was it showing as open
     * forever.
     */
    name: "tasks.sync",
    label: "TickTick sync",
    everyMin: 5,
    maxMs: 40_000,
    run: async () => {
      const { syncTasks } = await import("@/core/tasks/sync");
      const r = await syncTasks();
      // No connection is a state of the world, and Pulse has its own line for
      // it. Only a sync that should have worked is a failed job.
      if (!r.ok && /not connected/i.test(r.reason ?? "")) return { skipped: r.reason };
      return {
        ok: r.ok,
        ...(r.reason ? { reason: r.reason } : {}),
        imported: r.createdInSage + r.adopted,
        exported: r.createdInTickTick,
        completed: r.completedInSage + r.completedInTickTick,
        edited: r.editsToSage + r.editsToTickTick,
      };
    },
  },
  {
    // Costs model quota, so hourly and only while he is plausibly awake.
    name: "notifications",
    label: "Notifications",
    everyMin: 60,
    hours: [6, 23],
    maxMs: 30_000,
    run: async () => {
      const { runNotifications } = await import("@/core/notify/engine");
      const r = (await runNotifications()) as { error?: string; considered?: number; sent?: string[] };
      if (r.error) return { ok: false, error: r.error };
      return { considered: r.considered ?? 0, sent: r.sent?.length ?? 0 };
    },
  },
  {
    /*
     * The briefing writes itself.
     *
     * Hourly, and cheap: `cachedDebrief` returns the existing text for the
     * current half-day, so this is one indexed read on most beats and a model
     * call on two.
     */
    name: "briefing",
    label: "Write the briefing",
    everyMin: 60,
    needsMs: 15_000,
    maxMs: 45_000,
    run: async () => {
      const { briefBucket, cachedDebrief, generateDebrief } = await import("@/core/brief/debrief");
      const bucket = briefBucket();
      if (await cachedDebrief(bucket)) return { bucket };
      await generateDebrief();
      return { wrote: bucket };
    },
  },
  {
    // Hourly is plenty for noticing that something died, and it only speaks
    // when something newly has.
    name: "watchdog",
    label: "Watch for faults",
    everyMin: 60,
    maxMs: 20_000,
    run: async () => {
      const { runWatchdog } = await import("./pulse-read");
      return runWatchdog();
    },
  },
  {
    // Half an hour is long enough to forgive a restart and short enough that
    // he hears it before a customer writes in.
    name: "uptime",
    label: "Are your products up",
    everyMin: 30,
    maxMs: 25_000,
    run: async () => (await import("@/core/registers-jobs")).runUptime(),
  },
  {
    // The morning, so a date falling today can still be dealt with today.
    name: "vault",
    label: "Net worth and dates due",
    everyMin: DAILY,
    hours: [8, 22],
    catchUp: true,
    maxMs: 25_000,
    run: async () => (await import("@/core/registers-jobs")).runVault(),
  },
  {
    // Early enough to still do something about it, late enough that the day
    // has had its chance.
    name: "habits",
    label: "Habits at risk",
    everyMin: DAILY,
    hours: [20, 22],
    maxMs: 15_000,
    run: async () => {
      const [{ listHabits }, { nudgeFor }] = await Promise.all([import("@/core/habits/store"), import("@/core/habits")]);
      const line = nudgeFor(await listHabits());
      if (!line) return { skipped: "nothing at risk" };
      const { sendPush } = await import("@/infrastructure/push");
      const sent = await sendPush({ title: "Before the day ends", body: line, tag: "habits", url: "/habits" });
      return { sent };
    },
  },
  {
    // Off until it is switched on, on the Fitness page.
    name: "water",
    label: "Water reminder",
    everyMin: 115,
    hours: [8, 23],
    maxMs: 15_000,
    run: async () => (await import("@/core/health/now")).waterReminder(),
  },
  {
    // The day's close only means anything at the day's close, so neither this
    // nor the digest is marked catchUp.
    name: "close-day",
    label: "Close the health day",
    everyMin: DAILY,
    hours: [21, 24],
    maxMs: 20_000,
    run: async () => {
      const { closeHealthDay } = await import("@/core/health/daily");
      const c = await closeHealthDay();
      return c ? { closed: c.day, steps: c.steps ?? 0 } : { skipped: "already closed" };
    },
  },
  {
    name: "daily-digest",
    label: "Learning log",
    everyMin: DAILY,
    hours: [21, 24],
    needsMs: 15_000,
    maxMs: 30_000,
    run: async () => {
      const { maybeSaveDailyDigest } = await import("@/core/review/daily");
      return (await maybeSaveDailyDigest()) ? { wrote: "tonight's log" } : { skipped: "a quiet day, or already written" };
    },
  },
  {
    // Sundays only, decided inside. Every two hours rather than daily so one
    // failed send on Sunday evening is not the whole week's review.
    name: "weekly-review",
    label: "Sunday review",
    everyMin: 120,
    hours: [18, 24],
    needsMs: 15_000,
    maxMs: 40_000,
    run: async () => {
      const { maybeSendWeeklyReview } = await import("@/core/review/weekly");
      return maybeSendWeeklyReview();
    },
  },
  {
    /*
     * Notice things worth doing, and do the ones standing permission covers.
     *
     * Half-hourly rather than every minute, and that is about cost, not
     * caution. The receipts producer reads the mailbox and runs an LLM over
     * what it finds; at one-minute cadence that is a free tier spent by
     * lunchtime on re-reading the same thirty emails.
     */
    name: "agency",
    label: "Look for things worth doing",
    everyMin: 30,
    needsMs: 15_000,
    maxMs: 45_000,
    run: async () => {
      const [{ runProducers }, { listProposals, getSettings }, { execute }, { mayAutoRun }] = await Promise.all([
        import("@/core/agency/producers"), import("@/core/agency/store"),
        import("@/core/agency/act"), import("@/core/agency/types"),
      ]);
      const reports = await runProducers();
      const settings = await getSettings();
      const open = await listProposals({ status: ["proposed"] });
      let acted = 0;
      for (const p of open) {
        if (!mayAutoRun(p.kind, settings)) continue;
        await execute(p, true);
        acted++;
      }
      return { proposed: reports.reduce((a, r) => a + r.proposed, 0), acted };
    },
  },
  {
    // The exchange publishes the day's file in the early evening. The crawler
    // can keep its own timetable, but only if whoever hosts it switched that
    // on; asking costs one request and it skips what it already has.
    name: "stocks",
    label: "Collect the day's share prices",
    everyMin: DAILY,
    hours: [19, 24],
    needsMs: 25_000,
    maxMs: 55_000,
    run: async () => {
      const { crowlerExpected, refresh } = await import("@/core/crowler/client");
      if (!crowlerExpected()) return { skipped: "no crawler set up" };
      const r = await refresh();
      return { prices: r.prices, news: r.news };
    },
  },
  {
    // Cheap, idempotent, and catches a session logged during the day.
    name: "hevy",
    label: "Workout sync",
    everyMin: 180,
    hours: [6, 23],
    maxMs: 20_000,
    run: async () => {
      if (!process.env.HEVY_API_KEY) return { skipped: "HEVY_API_KEY is not set" };
      const { syncHevy } = await import("@/core/health/hevy");
      return syncHevy();
    },
  },
  {
    name: "cards",
    label: "Today's flashcards",
    everyMin: DAILY,
    hours: [5, 12],
    catchUp: true,
    needsMs: 15_000,
    maxMs: 40_000,
    run: async () => {
      const { generateDailyCards } = await import("@/core/retention/cards");
      return { made: await generateDailyCards() };
    },
  },
  {
    name: "career-scan",
    label: "Scan mail for applications",
    everyMin: DAILY,
    needsMs: 15_000,
    maxMs: 40_000,
    run: async () => {
      const { maybeScanInbox } = await import("@/core/career/scan");
      return maybeScanInbox();
    },
  },
  {
    // Once a night, early enough to be finished before he wakes, late enough
    // that anything logged in the evening is already in.
    name: "night-shift",
    label: "The night shift",
    everyMin: DAILY,
    hours: [3, 6],
    catchUp: true,
    needsMs: 30_000,
    run: async () => {
      const { runNightShift } = await import("@/core/night/shift");
      return { found: (await runNightShift()).items.length };
    },
  },
  {
    name: "memory",
    label: "Consolidate memories",
    everyMin: DAILY,
    needsMs: 20_000,
    maxMs: 60_000,
    run: async () => {
      const { maybeConsolidateMemories } = await import("@/core/memory/consolidate");
      return (await maybeConsolidateMemories()) ? { did: "a pass" } : { skipped: "not due" };
    },
  },
  {
    // Weekly, guarded on the last stored report rather than the clock, so a
    // missed week produces one at the next chance instead of waiting another
    // seven days.
    name: "life-report",
    label: "Weekly life report",
    everyMin: DAILY,
    needsMs: 20_000,
    maxMs: 60_000,
    run: async () => {
      const { maybeGenerateLifeReport } = await import("@/core/report/life");
      return (await maybeGenerateLifeReport()) ? { wrote: "this week's report" } : { skipped: "not due" };
    },
  },
  {
    // The one job whose failure cannot be undone later. It used to be able to
    // fail every night without leaving a trace anywhere.
    name: "backup",
    label: "Off-site backup",
    everyMin: DAILY,
    hours: [3, 5],
    catchUp: true,
    needsMs: 20_000,
    run: async () => {
      // Pulse has a line for "no backup is set up". A job that was never asked
      // to do anything has not failed at it.
      if (!process.env.BACKUP_REPO) return { skipped: "BACKUP_REPO is not set" };
      const { runBackup } = await import("./backup");
      const r = await runBackup();
      return r.ok ? { rows: r.rows } : { ok: false, error: r.error };
    },
  },
  {
    // Retention is per-type and conservative — see ./retention.
    name: "prune",
    label: "Housekeeping",
    everyMin: DAILY,
    hours: [2, 6],
    catchUp: true,
    maxMs: 40_000,
    run: async () => {
      const { pruneEvents } = await import("./retention");
      return { removed: (await pruneEvents()).total };
    },
  },
];
