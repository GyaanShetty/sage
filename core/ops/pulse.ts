import { clockState, effectiveState, type ClockBeat, type Job, type JobRun } from "./heartbeat";

/**
 * Is SAGE alive?
 *
 * Everything here is built to degrade rather than crash, which is right, and
 * it has a cost: a thing that has stopped looks exactly like a thing with
 * nothing to say. The calendar was empty for seven weeks because a sign-in had
 * died. The clock had never run at all. There was no backup. Every page was
 * up, and the status strip said NOMINAL, because it always says NOMINAL.
 *
 * This is the one place that has to be told something is fine before it will
 * say so. The judging is pure; the reading is in ./pulse-read.
 */

export type PulseState = "ok" | "watch" | "down" | "off";

export interface PulseLine {
  key: string;
  label: string;
  state: PulseState;
  /** Two or three words. */
  value: string;
  /** What that means for him, in a sentence. */
  detail: string;
  fix?: { label: string; href: string };
}

export interface PulseInput {
  clock: ClockBeat[];
  integrations: { provider: string; status: string; expiresAt: string | null; renews: boolean }[];
  /** Providers with OAuth credentials set, so they could be connected. */
  available: string[];
  backup: {
    configured: boolean; takenAt: string | null; rows: number | null; error: string | null;
    drill: { ok: boolean; at: string; problems: string[] } | null;
  };
  ai: { keys: number; healthy: number };
  push: { configured: boolean; devices: number };
  /** `date` is the trading day its newest prices are from. */
  crowler: { configured: boolean; up: boolean; date: string | null };
}

const MIN = 60_000;
const DAY = 86_400_000;

export function span(ms: number): string {
  const min = Math.round(Math.abs(ms) / MIN);
  const n = (v: number, unit: string) => `${v} ${unit}${v === 1 ? "" : "s"}`;
  if (min < 90) return n(min, "minute");
  if (min < 48 * 60) return n(Math.round(min / 60), "hour");
  return n(Math.round(min / 1440), "day");
}

const NAMES: Record<string, { label: string; lost: string; href: string }> = {
  google: { label: "Google", lost: "No calendar, no mail, no prep nudges.", href: "/api/integrations/google" },
  ticktick: { label: "TickTick", lost: "Tasks stop crossing over in either direction.", href: "/api/integrations/ticktick" },
  spotify: { label: "Spotify", lost: "No now-playing, no voice control of music.", href: "/api/integrations/spotify" },
  outlook: { label: "Outlook", lost: "No Outlook mail.", href: "/settings" },
};

/** Something asks Google for a token every quarter of an hour, so a stale one
 *  means the asking is failing. Nothing polls the others like that. */
const POLLED = new Set(["google"]);
const STALE_MS = 2 * DAY;
const WARN_DAYS = 21;

/**
 * Whether a connection has stopped working, going by what is stored.
 *
 * A row can say "active" for months after Google stopped answering, because
 * nothing writes to it when a renewal fails. The date the last token ran out
 * is the honest part. Settings asks this too, so the two pages cannot disagree.
 */
export function signedOut(row: PulseInput["integrations"][number], now: Date): boolean {
  if (row.status !== "active") return true;
  if (!row.expiresAt) return false;
  const left = new Date(row.expiresAt).getTime() - now.getTime();
  return row.renews ? POLLED.has(row.provider) && -left > STALE_MS : left <= 0;
}

function clockLine(beats: ClockBeat[], now: Date): PulseLine {
  const c = clockState(beats, now);
  const since = c.ageMin === null ? "" : span(c.ageMin * MIN);
  const base = { key: "clock", label: "Clock" };
  const fix = { label: "Set it up", href: "/pulse#clock" };
  switch (c.state) {
    case "running": return { ...base, state: "ok", value: "Running", detail: `${c.by} knocked ${since} ago.` };
    case "app-only": return {
      ...base, state: "watch", value: "While open", fix,
      detail: "This tab is keeping time. Close it and reminders wait for one of two daily runs.",
    };
    case "daily-only": return {
      ...base, state: "down", value: "Twice a day", fix,
      detail: `Last ran ${since} ago. Reminders arrive hours late and price alerts never fire.`,
    };
    case "stopped": return { ...base, state: "down", value: "Stopped", fix, detail: `Nothing has knocked for ${since}. Last was ${c.by}.` };
    default: return { ...base, state: "down", value: "Never started", fix, detail: "Nothing is driving reminders, alerts or the night shift." };
  }
}

function connectionLine(provider: string, input: PulseInput, now: Date): PulseLine | null {
  const name = NAMES[provider];
  const row = input.integrations.find((i) => i.provider === provider);
  if (!row && !input.available.includes(provider)) return null;

  const base = { key: provider, label: name.label };
  const reconnect = { label: "Reconnect", href: name.href };
  if (!row) return { ...base, state: "off", value: "Not connected", detail: "Available, never connected.", fix: { label: "Connect", href: name.href } };

  const left = row.expiresAt ? new Date(row.expiresAt).getTime() - now.getTime() : null;
  if (row.status !== "active") {
    return { ...base, state: "down", value: "Signed out", detail: name.lost, fix: reconnect };
  }
  if (row.renews) {
    if (left !== null && signedOut(row, now)) {
      return { ...base, state: "down", value: "Signed out", detail: `No renewal has worked for ${span(left)}. ${name.lost}`, fix: reconnect };
    }
    return { ...base, state: "ok", value: "Connected", detail: "Renews itself." };
  }
  if (left === null) return { ...base, state: "ok", value: "Connected", detail: "No expiry given." };
  if (left <= 0) return { ...base, state: "down", value: "Expired", detail: `Ran out ${span(left)} ago. ${name.lost}`, fix: reconnect };
  const days = Math.floor(left / DAY);
  return days <= WARN_DAYS
    ? { ...base, state: "watch", value: `${span(left)} left`, detail: "It can't renew itself. Reconnecting resets the count.", fix: reconnect }
    : { ...base, state: "ok", value: "Connected", detail: `${span(left)} until it needs reconnecting.` };
}

function backupLine(b: PulseInput["backup"], now: Date): PulseLine {
  const base = { key: "backup", label: "Backup" };
  if (!b.configured) {
    return {
      ...base, state: "watch", value: "Off",
      detail: "The only copy of everything here is the live database. Set BACKUP_REPO and GITHUB_TOKEN.",
      fix: { label: "How", href: "/pulse#backup" },
    };
  }
  const age = b.takenAt ? now.getTime() - new Date(b.takenAt).getTime() : null;
  if (age === null) return { ...base, state: "down", value: "None yet", detail: b.error ?? "Configured, and nothing has been saved." };
  if (b.drill && !b.drill.ok) return { ...base, state: "down", value: "Won't restore", detail: b.drill.problems[0] ?? "The last test failed." };
  if (age > 3 * DAY) return { ...base, state: "down", value: `${span(age)} old`, detail: b.error ?? "The nightly run has stopped." };
  const tested = b.drill ? `Tested ${span(now.getTime() - new Date(b.drill.at).getTime())} ago.` : "Never tested.";
  return {
    ...base, state: age > 1.5 * DAY ? "watch" : "ok", value: `${span(age)} old`,
    detail: `${b.rows?.toLocaleString("en-IN") ?? "?"} rows. ${tested}`,
  };
}

/** A long weekend with a holiday against it is five days without a price. */
const PRICES_STALE = 6 * DAY;

function crowlerLine(c: PulseInput["crowler"], now: Date): PulseLine {
  const base = { key: "crowler", label: "Stock Crowler" };
  const open = { label: "Open", href: "/crowler" };
  if (!c.configured) return { ...base, state: "off", value: "Not set up", detail: "The live site runs its own once CRON_SECRET is set.", fix: open };
  if (!c.up) return { ...base, state: "down", value: "Not answering", detail: "No share prices, movers or company lookups." };
  if (!c.date) return { ...base, state: "watch", value: "Empty", detail: "Running, with nothing collected yet.", fix: open };
  const age = now.getTime() - new Date(`${c.date}T10:00:00Z`).getTime();
  return age > PRICES_STALE
    ? { ...base, state: "watch", value: `${span(age)} old`, detail: "Running, but the evening collection has stopped.", fix: open }
    : { ...base, state: "ok", value: "Running", detail: `Prices from ${c.date}.` };
}

export function assess(input: PulseInput, now = new Date()): PulseLine[] {
  const { ai, push } = input;
  return [
    clockLine(input.clock, now),
    ...Object.keys(NAMES).map((p) => connectionLine(p, input, now)).filter((l): l is PulseLine => l !== null),
    backupLine(input.backup, now),
    ai.keys === 0
      ? { key: "ai", label: "AI", state: "down", value: "No key", detail: "No chat, no briefings, no marking.", fix: { label: "Add one", href: "/settings" } }
      : ai.healthy === 0
        ? { key: "ai", label: "AI", state: "watch", value: "Out of quota", detail: `All ${ai.keys} keys are resting. They come back on their own.` }
        : { key: "ai", label: "AI", state: "ok", value: `${ai.healthy} of ${ai.keys} ready`, detail: "Keys are used in order, one at a time." },
    !push.configured
      ? { key: "push", label: "Notifications", state: "watch", value: "Off", detail: "No VAPID keys, so nothing can reach your phone." }
      : push.devices === 0
        ? { key: "push", label: "Notifications", state: "watch", value: "No device", detail: "Nothing is signed up to receive them.", fix: { label: "Turn on", href: "/settings" } }
        : { key: "push", label: "Notifications", state: "ok", value: `${push.devices} device${push.devices === 1 ? "" : "s"}`, detail: "Signed up for push." },
    crowlerLine(input.crowler, now),
  ];
}

/* ── the jobs ────────────────────────────────────────────────────────────── */

export type JobVerdict = "ok" | "running" | "skipped" | "failed" | "late" | "never";

export interface JobLine {
  name: string; label: string; state: JobVerdict;
  at: string | null; okAt: string | null; everyMin: number; ms: number | null; note: string | null;
}

export function assessJobs(
  jobs: (Pick<Job, "name" | "everyMin" | "hours" | "marketHours"> & { label: string })[],
  runs: Record<string, JobRun | undefined>,
  now = new Date(),
): JobLine[] {
  return jobs.map((j) => {
    const r = runs[j.name];
    const base = { name: j.name, label: j.label, everyMin: j.everyMin, at: r?.at ?? null, okAt: r?.okAt ?? null, ms: r?.ms ?? null, note: r?.note ?? null };
    if (!r) return { ...base, state: "never" as const };

    // Quiet time is not lateness: a job with a window sits out most of the day,
    // and one that follows the market sits out the weekend.
    const rest = j.marketHours ? 4 * 1440 : j.hours ? 1440 : 0;
    const age = (now.getTime() - new Date(r.at).getTime()) / MIN;
    const state = effectiveState(r, now);
    if (state !== "failed" && age > j.everyMin * 3 + 15 + rest) return { ...base, state: "late" as const };
    return { ...base, state };
  });
}

/** The jobs as one line among the others, so a dead one can raise the alarm. */
export function jobsLine(jobs: JobLine[], now = new Date()): PulseLine {
  const base = { key: "jobs", label: "Jobs" };
  const failing = jobs.filter((j) => j.state === "failed");
  if (failing.length) {
    const longest = failing.some((j) => !j.okAt || now.getTime() - new Date(j.okAt).getTime() > 2 * DAY);
    return {
      ...base, state: longest ? "down" : "watch", value: `${failing.length} failing`,
      detail: failing.map((j) => j.label).slice(0, 3).join(", ") + (failing.length > 3 ? ` and ${failing.length - 3} more` : "") + ".",
      fix: { label: "See why", href: "/pulse#jobs" },
    };
  }
  // Late is the clock's fault, and the clock has a line of its own.
  const late = jobs.filter((j) => j.state === "late").length;
  if (late) return { ...base, state: "watch", value: `${late} waiting`, detail: "Overdue, because nothing has knocked." };
  const run = jobs.filter((j) => j.state !== "never").length;
  return { ...base, state: run ? "ok" : "off", value: run ? `${run} of ${jobs.length} have run` : "None yet", detail: run ? "None failing." : "Waiting for the first knock." };
}

export function headline(lines: PulseLine[]): { state: PulseState; text: string } {
  const down = lines.filter((l) => l.state === "down");
  const watch = lines.filter((l) => l.state === "watch");
  if (down.length) return { state: "down", text: down.length === 1 ? `${down[0].label} is down.` : `${down.length} things are down.` };
  if (watch.length) return { state: "watch", text: watch.length === 1 ? `${watch[0].label} needs a look.` : `${watch.length} things need a look.` };
  return { state: "ok", text: "Everything is running." };
}

/* ── telling him ─────────────────────────────────────────────────────────── */

/** Fault key → when it was last announced. */
export type OpenFaults = Record<string, string>;
const REMIND_MS = 7 * DAY;

/**
 * Say it once.
 *
 * An alert that repeats hourly gets muted, and one that never repeats gets
 * swiped away on a bad morning and forgotten for seven weeks. So: once when it
 * breaks, and once a week for as long as it stays broken.
 */
export function trackFaults(open: OpenFaults, lines: PulseLine[], now = new Date()): { announce: PulseLine[]; open: OpenFaults } {
  const next: OpenFaults = {};
  const announce: PulseLine[] = [];
  for (const l of lines) {
    if (l.state !== "down") continue;
    const told = open[l.key];
    if (told && now.getTime() - new Date(told).getTime() < REMIND_MS) { next[l.key] = told; continue; }
    next[l.key] = now.toISOString();
    announce.push(l);
  }
  return { announce, open: next };
}
