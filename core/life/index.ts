import { addDays, type HabitState } from "@/core/habits";
import { inHand, type State } from "@/core/upkeep";

/**
 * A year of a life on one grid.
 *
 * Every area answers the same question about every day: how much of what was
 * meant to happen did. The answer is a pair, got and of, so days add up to
 * weeks honestly. A day nobody wrote anything down for has no pair at all. It
 * is not a nought, and it is never drawn as one.
 *
 *   health    steps, sleep and water against their goals, and workouts done
 *   work      tasks due that day, plus anything else finished
 *   money     spending that day against the month's budget, spread evenly
 *   learning  minutes against the hours the subjects ask for
 *   habits    ticks against how often each one is meant to happen
 *   people    who had been spoken to recently enough
 *   house     which jobs were up to date
 *
 * Pure: ./read brings the rows.
 */

export const AREAS = [
  { id: "health", name: "Health", href: "/health" },
  { id: "work", name: "Work", href: "/workspace" },
  { id: "money", name: "Money", href: "/assets" },
  { id: "learning", name: "Learning", href: "/study" },
  { id: "habits", name: "Habits", href: "/habits" },
  { id: "people", name: "People", href: "/people" },
  { id: "house", name: "House", href: "/house" },
] as const;
export type AreaId = (typeof AREAS)[number]["id"];
export const isArea = (v: unknown): v is AreaId => AREAS.some((a) => a.id === v);

export type Zoom = "year" | "week" | "day";
export const WEEKS = 52;

export type Pair = [got: number, of: number];
export type Days = Map<string, Pair>;

export const share = (p: Pair | null | undefined): number | null => (p && p[1] > 0 ? Math.min(1, Math.max(0, p[0] / p[1])) : null);
export function add(days: Days, day: string, got: number, of: number): void {
  const p = days.get(day);
  if (p) { p[0] += got; p[1] += of; } else days.set(day, [got, of]);
}

/** 52 blocks of seven days, the last one ending today. */
export const spanOf = (today: string): string[] => Array.from({ length: WEEKS * 7 }, (_, i) => addDays(today, i - WEEKS * 7 + 1));

/* ── each area's days ────────────────────────────────────────────────── */

const part = (v: number | null | undefined, goal: number) => Math.min(1, (v ?? 0) / goal);

export function healthDays(metrics: { day: string; steps: number | null; sleepHours: number | null; waterMl: number | null }[], workouts: { day: string }[], goals: { steps: number; sleepHours: number; waterMl: number }): Days {
  const out: Days = new Map();
  for (const m of metrics) {
    // Only what was measured. A watch left on the shelf is not a day of no steps.
    if (m.steps && goals.steps) add(out, m.day, part(m.steps, goals.steps), 1);
    if (m.sleepHours && goals.sleepHours) add(out, m.day, part(m.sleepHours, goals.sleepHours), 1);
    if (m.waterMl && goals.waterMl) add(out, m.day, part(m.waterMl, goals.waterMl), 1);
  }
  for (const w of workouts) add(out, w.day, 1, 1);
  return out;
}

export interface Todo { id: string; done: boolean; due: string | null }
/** `finished` is the day a task was ticked off, where that was written down. */
export function todoDays(tasks: Todo[], finished: Map<string, string>, today: string): Days {
  const out: Days = new Map(), seen = new Set<string>();
  for (const t of tasks) {
    const on = finished.get(t.id);
    seen.add(t.id);
    if (t.due && t.due <= today) {
      // Done, but nobody knows when, is given the benefit of the doubt.
      add(out, t.due, t.done && (!on || on <= t.due) ? 1 : 0, 1);
      if (t.done && on && on > t.due) add(out, on, 1, 1);
    } else if (t.done && on) add(out, on, 1, 1);
  }
  // Since deleted, but it was still done.
  for (const [id, on] of finished) if (!seen.has(id)) add(out, on, 1, 1);
  return out;
}

export function moneyDays(spent: { day: string; amount: number; recurring?: boolean }[], capOf: (month: string) => number | null): Days {
  const by = new Map<string, number>(), out: Days = new Map();
  // Rent on the first is planned for. It does not make the first a bad day.
  for (const e of spent) if (!e.recurring) by.set(e.day, (by.get(e.day) ?? 0) + e.amount);
  for (const [day, sum] of by) {
    const cap = capOf(day.slice(0, 7));
    if (cap) out.set(day, [sum <= cap / 30.4 ? 1 : cap / 30.4 / sum, 1]);
  }
  return out;
}

export function minuteDays(minutes: Map<string, number>, aWeek: number): Days {
  const out: Days = new Map();
  for (const [day, n] of minutes) if (n > 0) out.set(day, [Math.min(1, n / (aWeek / 7)), 1]);
  return out;
}

export function habitDays(habits: HabitState[], span: string[]): Days {
  const out: Days = new Map();
  for (const h of habits) {
    const ticks = new Set(h.days), from = startOf(h);
    for (const d of span) {
      if (d < from) continue;
      // Three times a week isn't expected on any one day, so it only counts when it happens.
      if (h.perWeek === 7) add(out, d, ticks.has(d) ? 1 : 0, 1); else if (ticks.has(d)) add(out, d, 1, 1);
    }
  }
  return out;
}
const startOf = (h: HabitState) => { const at = h.createdAt.slice(0, 10); return h.days[0] && h.days[0] < at ? h.days[0] : at; };

export function upkeepDays(all: State[], span: string[]): Days {
  const out: Days = new Map();
  for (const d of span) { const p = inHand(all, d); if (p) out.set(d, p); }
  return out;
}

/* ── weeks ───────────────────────────────────────────────────────────── */

const sum = (days: Days, block: string[]): Pair | null => {
  let got = 0, of = 0;
  for (const d of block) { const p = days.get(d); if (p) { got += p[0]; of += p[1]; } }
  return of ? [got, of] : null;
};
const blocks = (span: string[]) => Array.from({ length: span.length / 7 }, (_, i) => span.slice(i * 7, i * 7 + 7));

export const weekShares = (days: Days, span: string[]): (number | null)[] => blocks(span).map((b) => share(sum(days, b)));

/** Against the week's minutes: one good evening is not a good week. */
export const minuteWeeks = (minutes: Map<string, number>, aWeek: number, span: string[]): (number | null)[] =>
  blocks(span).map((b) => { const n = b.reduce((a, d) => a + (minutes.get(d) ?? 0), 0); return n ? Math.min(1, n / aWeek) : null; });

export const habitWeeks = (habits: HabitState[], span: string[]): (number | null)[] => blocks(span).map((b) => {
  let got = 0, of = 0;
  for (const h of habits) {
    const from = startOf(h), live = b.filter((d) => d >= from).length;
    if (!live) continue;
    const want = Math.min(h.perWeek, live);
    of += want; got += Math.min(want, h.days.filter((d) => d >= b[0] && d <= b[6]).length);
  }
  return share([got, of]);
});

/* ── what it says ────────────────────────────────────────────────────── */

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * One sentence about how two areas move together, or how one has changed.
 * Nothing at all when there aren't enough days to say it.
 */
export function noticed(days: Record<AreaId, (number | null)[]>, weeks: Record<AreaId, (number | null)[]>): string | null {
  let best: { gap: number; text: string } | null = null;
  const ids = AREAS.filter((a) => a.id !== "people" && a.id !== "house");
  for (const a of ids) for (const b of ids) {
    if (a.id === b.id) continue;
    const both = days[a.id].flatMap((x, i) => { const y = days[b.id][i]; return x === null || y === null ? [] : [[x, y] as const]; });
    if (both.length < 24) continue;
    const mid = [...both].map((p) => p[0]).sort((x, y) => x - y)[both.length >> 1];
    const hi = both.filter((p) => p[0] >= mid).map((p) => p[1]), lo = both.filter((p) => p[0] < mid).map((p) => p[1]);
    if (hi.length < 8 || lo.length < 8) continue;
    const g = mean(hi) - mean(lo);
    if (Math.abs(g) >= 0.15 && Math.abs(g) > (best?.gap ?? 0)) best = { gap: Math.abs(g), text: `On your better days for ${a.name.toLowerCase()}, ${b.name.toLowerCase()} comes out at ${pct(mean(hi))}. On the others, ${pct(mean(lo))}. That is over ${both.length} days.` };
  }
  if (best) return best.text;
  for (const a of AREAS) {
    const w = weeks[a.id], now = w[w.length - 1], was = w[w.length - 2];
    if (now === null || was === null) continue;
    const g = now - was;
    if (Math.abs(g) >= 0.15 && Math.abs(g) > (best?.gap ?? 0)) best = { gap: Math.abs(g), text: `${a.name} is ${g > 0 ? "up" : "down"} from ${pct(was)} last week to ${pct(now)}.` };
  }
  return best?.text ?? null;
}

const WORDS: [AreaId, RegExp][] = [
  ["learning", /\b(lecture|class|lab|tutorial|seminar|exam|quiz|viva|study|revision|revise|assignment|course|lesson)\b/i],
  ["health", /\b(gym|run|workout|training|yoga|walk|swim|doctor|dentist|physio|clinic|checkup|sleep)\b/i],
  ["people", /\b(birthday|call (?:mum|mom|dad|home|amma|appa)|dinner|lunch|drinks|party|wedding|coffee with|catch up)\b/i],
  ["house", /\b(plumber|electrician|carpenter|cleaning|cleaner|delivery|repair|laundry|groceries|landlord|service the)\b/i],
  ["money", /\b(bank|tax|emi|invoice|insurance|rent|bill|payroll)\b/i],
];
/** Which area something in the diary belongs to, by its words. Work when they don't say. */
export const areaOf = (title: string): AreaId => WORDS.find(([, says]) => says.test(title))?.[0] ?? "work";

/** Put minutes into the hours they fell in. `from` is minutes after midnight. */
export function spread(row: number[], from: number, minutes: number): void {
  let at = Math.max(0, from), left = Math.min(minutes, 1440 - at);
  while (left > 0) {
    const h = Math.floor(at / 60), n = Math.min(left, 60 - (at % 60));
    row[h] = Math.min(60, row[h] + n);
    at += n; left -= n;
  }
}

/* ── what the page is sent ───────────────────────────────────────────── */

/** Something to do. With `act` it can be ticked off where it stands. */
export interface Next { id: string; text: string; detail?: string; late?: boolean; href: string; act?: { url: string; method: "POST" | "PATCH"; on: object; off: object; scope: string } }
export interface Fact { label: string; value: string; bad?: boolean }
export interface Area { id: AreaId; value: string; say: string; bad?: boolean; goal: Goal | null; next: Next[]; facts: Fact[]; opens: { label: string; href: string }[] }
export interface Goal { text: string; by?: string; done: number }
/** `task` is set when it can be ticked off where it stands. */
export interface Slot { at: string; hour: number; text: string; area: AreaId; past: boolean; /** When it ends, for what has an end. */ to?: string; task?: string; done?: boolean }
export interface Life {
  today: string; hour: number;
  span: string[];
  days: Record<AreaId, (number | null)[]>; weeks: Record<AreaId, (number | null)[]>;
  hours: Hours; areas: Area[]; slots: Slot[];
  /** Open tasks whose day has gone by. */
  late: number;
  jobs: { label: string; value: string; bad?: boolean }[];
  noticed: string | null;
}
/** Minutes in each hour of one day. */
export interface Hours { day: string; rows: Record<AreaId, number[]> }

/** Where a line like "money this week" leads, or null when it isn't one. */
export function readPlace(line: string): string | null {
  const m = line.trim().toLowerCase().replace(/\?$/, "").match(/^(?:show (?:me )?)?(?:my )?(\S.*?)\s+(?:this |my |for the |the )?(year|week|today|day)$/);
  if (!m) return null;
  const said = m[1].trim(), zoom: Zoom = m[2] === "year" ? "year" : m[2] === "week" ? "week" : "day";
  if (/^(all|everything|life)$/.test(said)) return `/dashboard?zoom=${zoom}`;
  const area = AREAS.find((a) => a.name.toLowerCase() === said || a.id === said)?.id
    ?? ({ sleep: "health", steps: "health", body: "health", tasks: "work", spending: "money", study: "learning", habit: "habits", friends: "people", family: "people", home: "house", chores: "house" } as Record<string, AreaId>)[said];
  return area ? `/dashboard?area=${area}&zoom=${zoom}` : null;
}
