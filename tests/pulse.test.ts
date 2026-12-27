import { test } from "node:test";
import assert from "node:assert/strict";
import { assess, assessJobs, headline, signedOut, trackFaults, type PulseInput } from "@/core/ops/pulse";
import { inspectBackup } from "@/core/ops/backup";
import { grantIsDead } from "@/infrastructure/integrations/tokens";

/**
 * Pulse exists because everything in SAGE degrades quietly.
 *
 * So the tests that matter are the ones where something is broken and the old
 * surfaces all said it was fine.
 */

const NOW = new Date("2026-12-25T06:00:00Z");
const ago = (min: number) => new Date(NOW.getTime() - min * 60_000).toISOString();
const ahead = (days: number) => new Date(NOW.getTime() + days * 86_400_000).toISOString();

const healthy: PulseInput = {
  clock: [{ by: "supabase", at: ago(1) }],
  integrations: [
    { provider: "google", status: "active", expiresAt: ago(-40), renews: true },
    { provider: "ticktick", status: "active", expiresAt: ahead(120), renews: false },
  ],
  available: ["google", "ticktick", "spotify"],
  backup: { configured: true, takenAt: ago(60 * 5), rows: 900, error: null, drill: { ok: true, at: ago(60 * 24), problems: [] } },
  ai: { keys: 5, healthy: 5 },
  push: { configured: true, devices: 2 },
  crowler: { configured: true, up: true, date: NOW.toISOString().slice(0, 10) },
};
const line = (input: PulseInput, key: string) => assess(input, NOW).find((l) => l.key === key)!;

test("a healthy SAGE has nothing to say", () => {
  const lines = assess(healthy, NOW);
  assert.equal(lines.filter((l) => l.state === "down" || l.state === "watch").length, 0);
  assert.equal(headline(lines).state, "ok");
  // Not connected is a choice, not a fault.
  assert.equal(line(healthy, "spotify").state, "off");
});

test("a sign-in nobody has been able to renew is down, whatever the row says", () => {
  // Exactly what production held: status "active", and a token seven weeks old.
  const stale = { ...healthy, integrations: [{ provider: "google", status: "active", expiresAt: ago(60 * 24 * 50), renews: true }] };
  const g = line(stale, "google");
  assert.equal(g.state, "down");
  assert.match(g.detail, /50 days/);
  assert.ok(g.fix?.href);

  const flagged = { ...healthy, integrations: [{ provider: "google", status: "expired", expiresAt: ago(10), renews: true }] };
  assert.equal(line(flagged, "google").state, "down");
});

test("settings and pulse agree on what is signed out", () => {
  const row = (provider: string, over: object) => ({ provider, status: "active", expiresAt: ago(10), renews: true, ...over });
  assert.equal(signedOut(row("google", {}), NOW), false, "ten minutes past is an ordinary renewal");
  assert.equal(signedOut(row("google", { expiresAt: ago(60 * 24 * 50) }), NOW), true, "fifty days is not");
  assert.equal(signedOut(row("spotify", { expiresAt: ago(60 * 24 * 50) }), NOW), false, "nothing polls this one, so silence proves nothing");
  assert.equal(signedOut(row("ticktick", { renews: false }), NOW), true, "run out, and cannot renew");
  assert.equal(signedOut(row("ticktick", { status: "expired", expiresAt: null }), NOW), true);
  assert.equal(signedOut(row("ticktick", { expiresAt: null }), NOW), false);
});

test("a token that cannot renew counts down before it dies", () => {
  const at = (days: number) => line({ ...healthy, integrations: [{ provider: "ticktick", status: "active", expiresAt: ahead(days), renews: false }] }, "ticktick");
  assert.equal(at(90).state, "ok");
  assert.equal(at(14).state, "watch");
  assert.match(at(14).value, /14 days/);
  assert.equal(at(-1).state, "down");
});

test("a clock that is only an open tab is not a clock", () => {
  assert.equal(line({ ...healthy, clock: [{ by: "app", at: ago(2) }] }, "clock").state, "watch");
  assert.equal(line({ ...healthy, clock: [] }, "clock").state, "down");
  assert.equal(line({ ...healthy, clock: [{ by: "vercel", at: ago(200) }] }, "clock").state, "down");
});

test("backups: missing, old and unrestorable are three different problems", () => {
  const b = (patch: Partial<PulseInput["backup"]>) => line({ ...healthy, backup: { ...healthy.backup, ...patch } }, "backup");
  assert.equal(b({ configured: false, takenAt: null }).state, "watch");
  assert.equal(b({ takenAt: null }).state, "down");
  assert.equal(b({ takenAt: ago(60 * 24 * 9) }).state, "down");
  const bad = b({ drill: { ok: false, at: ago(60), problems: ["2 Message rows point at a Thread that is not in the file."] } });
  assert.equal(bad.state, "down");
  assert.match(bad.detail, /Thread/);
  // The error is worth more than the age.
  assert.match(b({ takenAt: ago(60 * 24 * 9), error: "Bad credentials" }).detail, /Bad credentials/);
});

test("jobs: failing, late and never-run are told apart", () => {
  const jobs = [
    { name: "a", label: "A", everyMin: 1 }, { name: "b", label: "B", everyMin: 60 },
    { name: "c", label: "C", everyMin: 5 }, { name: "d", label: "D", everyMin: 1200, hours: [3, 5] as [number, number] },
    { name: "e", label: "E", everyMin: 30 },
  ];
  const out = assessJobs(jobs, {
    a: { job: "a", at: ago(1), state: "ok", okAt: ago(1) },
    b: { job: "b", at: ago(20), state: "failed", note: "no key", okAt: null },
    c: { job: "c", at: ago(400), state: "ok", okAt: ago(400) },
    // Eighteen hours since a job that runs once a night is not late.
    d: { job: "d", at: ago(60 * 18), state: "ok", okAt: ago(60 * 18) },
  }, NOW);
  assert.deepEqual(out.map((j) => j.state), ["ok", "failed", "late", "ok", "never"]);
});

test("a fault is announced once, not every hour, and again if it is ignored", () => {
  const down = [{ key: "google", label: "Google", state: "down" as const, value: "Signed out", detail: "" }];
  const first = trackFaults({}, down, NOW);
  assert.deepEqual(first.announce.map((l) => l.key), ["google"]);

  const hour = new Date(NOW.getTime() + 3_600_000);
  assert.equal(trackFaults(first.open, down, hour).announce.length, 0);

  const nextWeek = new Date(NOW.getTime() + 8 * 86_400_000);
  assert.equal(trackFaults(first.open, down, nextWeek).announce.length, 1);

  // Fixed, then broken again, is news again.
  const fixed = trackFaults(first.open, [{ ...down[0], state: "ok" }], hour);
  assert.deepEqual(fixed.open, {});
  assert.equal(trackFaults(fixed.open, down, hour).announce.length, 1);
});

test("only a revoked grant kills a connection", () => {
  assert.equal(grantIsDead(400, '{"error":"invalid_grant","error_description":"Token has been expired or revoked."}'), true);
  assert.equal(grantIsDead(503, "upstream"), false);
  assert.equal(grantIsDead(400, '{"error":"invalid_request"}'), false);
  // A wrong client secret is SAGE's problem; reconnecting would not fix it.
  assert.equal(grantIsDead(401, '{"error":"invalid_client"}'), false);
});

test("a backup is only good if a restore would take it", () => {
  const tables = Object.fromEntries(
    ["User", "Project", "Thread", "Automation", "Integration", "Source", "AgentRun", "Message", "Memory",
      "Chunk", "Note", "Task", "AgentStep", "AutomationRun", "Reminder", "Event"].map((t) => [t, [] as Record<string, unknown>[]]),
  );
  tables.User.push({ id: "u" });
  tables.Thread.push({ id: "t", userId: "u", projectId: null });
  tables.Message.push({ id: "m", threadId: "t" });
  const file = (over: Record<string, unknown> = {}) => ({
    sage: "backup", version: 1, takenAt: NOW.toISOString(),
    counts: Object.fromEntries(Object.entries(tables).map(([t, r]) => [t, r.length])), truncated: [], tables, ...over,
  });

  assert.deepEqual(inspectBackup(file()).problems, []);
  assert.equal(inspectBackup(file()).rows, 3);
  assert.equal(inspectBackup({ hello: "world" }).ok, false);
  assert.equal(inspectBackup(null).ok, false);

  const orphaned = inspectBackup(file({ tables: { ...tables, Thread: [] } }));
  assert.ok(orphaned.problems.some((p) => /Message.*Thread/.test(p)), orphaned.problems.join("\n"));

  const leaky = inspectBackup(file({ tables: { ...tables, Event: [{ id: "k", userId: "u", type: "ops.apikeys" }] } }));
  assert.ok(leaky.problems.some((p) => /keys/i.test(p)));

  assert.ok(inspectBackup(file({ counts: { Message: 40 } })).problems.some((p) => /says 40/.test(p)));
  assert.ok(inspectBackup(file({ failed: { Note: "timeout" } })).problems.some((p) => /Note could not be read/.test(p)));
});
