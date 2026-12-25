import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/*
 * The clock, and what it is allowed to claim.
 *
 * SAGE ran for months with nothing calling /api/beat, and every surface that
 * could have said so said "Nominal" instead. These pin the parts that make
 * that impossible to repeat.
 */

const MIN = 60_000;
const ago = (min: number, now: Date) => new Date(now.getTime() - min * MIN).toISOString();

test("a failed job is retried sooner than its cadence, a good one is not", async () => {
  const { isDue, RETRY_MIN } = await import("@/core/ops/heartbeat");
  const nightly = { name: "backup", everyMin: 60 * 20, run: async () => null };
  const now = new Date("2026-08-05T10:00:00.000Z");

  // One bad night used to cost the whole next day.
  assert.equal(isDue(nightly, ago(RETRY_MIN + 1, now), now, { failed: true }), true);
  assert.equal(isDue(nightly, ago(RETRY_MIN - 1, now), now, { failed: true }), false, "but not hammered");
  assert.equal(isDue(nightly, ago(RETRY_MIN + 1, now), now), false);

  // A job already faster than the retry keeps its own pace.
  const quick = { name: "reminders", everyMin: 1, run: async () => null };
  assert.equal(isDue(quick, ago(2, now), now, { failed: true }), true);
});

test("a one-minute job runs every minute, not every other one", async () => {
  const { isDue } = await import("@/core/ops/heartbeat");
  const now = new Date("2026-08-05T10:00:00.000Z");
  const last = new Date(now.getTime() - 59_700).toISOString();
  assert.equal(isDue({ everyMin: 1 }, last, now), true, "a caller 300ms early is still on time");
});

test("a fallback tick may do overnight work by day, but not the day's close", async () => {
  const { isDue } = await import("@/core/ops/heartbeat");
  // 03:20 UTC = 08:50 IST, which is when the free plan's morning cron lands.
  const morning = new Date("2026-08-05T03:20:00.000Z");
  const night = { name: "night-shift", everyMin: 1200, hours: [3, 6] as [number, number], catchUp: true, run: async () => null };
  const digest = { name: "daily-digest", everyMin: 1200, hours: [21, 24] as [number, number], run: async () => null };

  assert.equal(isDue(night, undefined, morning), false, "a live heartbeat keeps the window");
  assert.equal(isDue(night, undefined, morning, { catchUp: true }), true, "late beats never");
  assert.equal(isDue(digest, undefined, morning, { catchUp: true }), false,
    "summing up a day at breakfast is wrong whoever asks, and would burn the evening's run");
});

test("a job that returns ok:false has failed, whatever it did not throw", async () => {
  const { outcomeOf } = await import("@/core/ops/heartbeat");
  assert.equal(outcomeOf({ ok: false, error: "No BACKUP_REPO set" }).state, "failed");
  assert.match(outcomeOf({ ok: false, error: "No BACKUP_REPO set" }).note ?? "", /BACKUP_REPO/);
  assert.equal(outcomeOf({ ok: false, reason: "TickTick is not connected" }).state, "failed");
  // Not configured is a choice, not a fault. It must not light anything up.
  assert.deepEqual(outcomeOf({ skipped: "HEVY_API_KEY is not set" }), { state: "skipped", note: "HEVY_API_KEY is not set" });
  assert.equal(outcomeOf(null).state, "ok");
  assert.equal(outcomeOf(true).state, "ok");
  // Zeros say nothing, so they are not said.
  assert.deepEqual(outcomeOf({ fired: 0, added: 0 }), { state: "ok" });
  assert.deepEqual(outcomeOf({ fired: 2, added: 0 }), { state: "ok", note: "fired 2" });
});

test("the clock knows an outside caller from an open tab", async () => {
  const { clockState } = await import("@/core/ops/heartbeat");
  const now = new Date("2026-08-05T10:00:00.000Z");

  assert.equal(clockState([], now).state, "never");
  assert.equal(clockState([{ by: "supabase", at: ago(2, now) }], now).state, "running");
  assert.equal(clockState([{ by: "supabase", at: ago(300, now) }], now).state, "stopped");

  // The app ticking itself delivers reminders while someone is looking, and
  // nothing at all once they close the laptop. That is not a running clock.
  assert.equal(clockState([{ by: "app", at: ago(1, now) }], now).state, "app-only");
  assert.equal(clockState([{ by: "app", at: ago(1, now) }, { by: "worker", at: ago(1, now) }], now).state, "running");

  // Two crons a day is the floor, not a heartbeat.
  assert.equal(clockState([{ by: "vercel", at: ago(3, now) }], now).state, "daily-only");
});

test("a beat runs what is due, stops at its budget, and says what it left", async () => {
  const { runDue } = await import("@/core/ops/heartbeat");
  const now = new Date("2026-08-05T10:00:00.000Z");
  const seen: string[] = [];
  const store = {
    claimed: [] as string[],
    settled: [] as { name: string; state: string }[],
    async claim(name: string) { this.claimed.push(name); return name !== "taken"; },
    async settle(name: string, r: { state: string }) { this.settled.push({ name, state: r.state }); },
  };
  const job = (name: string, run: () => Promise<unknown>, more = {}) => ({ name, everyMin: 5, run, ...more });

  const result = await runDue([
    job("first", async () => { seen.push("first"); return { fired: 1 }; }),
    job("throws", async () => { throw new Error("upstream down"); }),
    job("taken", async () => { seen.push("taken"); }),
    job("hangs", () => new Promise(() => {}), { maxMs: 40 }),
    job("recent", async () => { seen.push("recent"); }),
    job("after", async () => { seen.push("after"); }),
    job("heavy", async () => { seen.push("heavy"); }, { needsMs: 60_000 }),
  ], { recent: { at: ago(1, now), state: "ok" } }, store, { now, budgetMs: 2_000 });

  assert.deepEqual(seen, ["first", "after"], "a throw or a hang must not stop the jobs behind it");
  assert.deepEqual(result.ran.map((r) => [r.job, r.state]), [
    ["first", "ok"], ["throws", "failed"], ["hangs", "failed"], ["after", "ok"],
  ]);
  assert.match(result.ran[2].note ?? "", /gave up/);
  assert.deepEqual(result.deferred, ["heavy"], "too big for what is left, so it waits for the next beat");
  assert.ok(!store.claimed.includes("heavy"), "and it must not be claimed, or it would not be due then");
  assert.ok(result.skipped.includes("recent"));

  // Every claim is settled. An unsettled claim reads as "died mid-run".
  assert.deepEqual(store.settled.map((s) => s.name), ["first", "throws", "hangs", "after"]);
});

test("every scheduled job is listed once, and reminders go first", async () => {
  const { JOBS } = await import("@/core/ops/jobs");
  const names = JOBS.map((j) => j.name);
  assert.equal(new Set(names).size, names.length, "a duplicate name would share one last-run");
  assert.equal(names[0], "reminders", "the only job with a deadline gets the budget first");
  assert.ok(names.includes("daily-digest") && names.includes("weekly-review"));
  for (const j of JOBS) assert.ok(j.label.length > 3, `${j.name} needs a label the Pulse page can show`);

  /*
   * The digest is gated on 9pm inside itself, and the only thing calling it
   * was a cron that fires at half past eight in the morning. It wrote nothing
   * from August onwards. The window here has to overlap the evening cron.
   */
  const evening = JOBS.find((j) => j.name === "daily-digest")!;
  const { isDue } = await import("@/core/ops/heartbeat");
  assert.equal(isDue(evening, undefined, new Date("2026-08-05T15:30:00.000Z"), { catchUp: true }), true);
});

test("both crons run the same job list the heartbeat does", () => {
  for (const f of ["app/api/cron/route.ts", "app/api/cron/evening/route.ts"]) {
    const src = readFileSync(f, "utf8");
    assert.match(src, /core\/ops\/jobs/, `${f} must not keep its own list — that is how the digest got lost`);
    assert.match(src, /catchUp: true/);
  }
});
