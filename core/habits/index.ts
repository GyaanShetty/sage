/**
 * Habits, as arithmetic.
 *
 * A habit is a name and how many days a week it should happen. A tick is a
 * day it did. Everything else — the streak, whether the week can still be
 * saved, whether to say anything this evening — is worked out from those.
 * Pure: the rows are in ./store.
 */

export interface Habit { id: string; name: string; perWeek: number; createdAt: string; archived?: boolean }
export interface Tick { habitId: string; day: string }

export interface HabitState extends Habit {
  days: string[];
  today: boolean;
  /** Ticks since Monday. */
  week: number;
  /** Days for a daily habit, weeks for the rest. */
  streak: number;
  unit: "day" | "week";
  best: number;
  /** Leaving it today breaks something that is otherwise intact. A week that
   *  is already lost is not at risk. */
  atRisk: boolean;
}

const DAY = 86_400_000;
const at = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const addDays = (day: string, n: number) => new Date(at(day) + n * DAY).toISOString().slice(0, 10);
/** Monday first: 0 to 6. */
export const weekday = (day: string) => (new Date(at(day)).getUTCDay() + 6) % 7;
export const mondayOf = (day: string) => addDays(day, -weekday(day));

export function clampTarget(n: unknown): number {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(7, Math.max(1, v)) : 7;
}

function dailyStreak(days: Set<string>, today: string): number {
  // Today not being done yet does not end a streak. Yesterday not being does.
  let d = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

const inWeek = (days: Set<string>, monday: string) => {
  let n = 0;
  for (let i = 0; i < 7; i++) if (days.has(addDays(monday, i))) n++;
  return n;
};

function weeklyStreak(days: Set<string>, today: string, target: number): number {
  let monday = mondayOf(today);
  let n = inWeek(days, monday) >= target ? 1 : 0;
  for (monday = addDays(monday, -7); inWeek(days, monday) >= target; monday = addDays(monday, -7)) n++;
  return n;
}

function longest(days: Set<string>, target: number): number {
  const sorted = [...days].sort();
  if (!sorted.length) return 0;
  const daily = target === 7;
  let best = 0, run = 0;
  if (daily) {
    sorted.forEach((d, i) => { run = i && sorted[i - 1] === addDays(d, -1) ? run + 1 : 1; best = Math.max(best, run); });
    return best;
  }
  for (let m = mondayOf(sorted[0]); m <= sorted[sorted.length - 1]; m = addDays(m, 7)) {
    run = inWeek(days, m) >= target ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export function assess(habit: Habit, ticks: Tick[], today: string): HabitState {
  const days = new Set(ticks.filter((t) => t.habitId === habit.id && t.day <= today).map((t) => t.day));
  const daily = habit.perWeek === 7;
  const week = inWeek(days, mondayOf(today));
  const done = days.has(today);
  const streak = daily ? dailyStreak(days, today) : weeklyStreak(days, today, habit.perWeek);
  const daysLeft = 7 - weekday(today); // today included
  const needed = habit.perWeek - week;
  return {
    ...habit, days: [...days].sort(), today: done, week, streak, unit: daily ? "day" : "week",
    best: Math.max(streak, longest(days, habit.perWeek)),
    atRisk: !done && (daily ? streak >= 2 : needed > 0 && needed === daysLeft),
  };
}

/** The evening line, or nothing. One message, never a list of failures. */
export function nudgeFor(states: HabitState[]): string | null {
  const risk = states.filter((s) => s.atRisk).sort((a, b) => b.streak - a.streak);
  if (!risk.length) return null;
  const s = risk[0];
  const lead = s.unit === "day" ? `${s.name}: ${s.streak} days so far, not yet today.` : `${s.name}: ${s.week} of ${s.perWeek} this week, and the days are running out.`;
  return risk.length === 1 ? lead : `${lead} ${risk.length - 1} more open.`;
}

const FILLER = new Set("a an and at did do done finished for from had i in it just my of on some the to today went with".split(" "));

/** The one habit he means, or nothing when it could be two. "Did the leetcode"
 *  is enough for "One LeetCode"; "read" is not enough when two habits read. */
export function findHabit<T extends { name: string }>(all: T[], said: string): T | null {
  const words = (t: string): string[] => t.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  const same = all.filter((h) => words(h.name).join(" ") === words(said).join(" "));
  if (same.length === 1) return same[0];
  const want = new Set(words(said).filter((w) => !FILLER.has(w)));
  const scored = all.map((h) => ({ h, n: words(h.name).filter((w) => want.has(w)).length })).sort((a, b) => b.n - a.n);
  if (!scored.length || !scored[0].n || scored[1]?.n === scored[0].n) return null;
  return scored[0].h;
}
