import { MUSCLE_NAMES, worked, type Lift, type Muscle, type Session } from "@/core/health/lift";
import { canDo, MOVES, moveNamed, type Kit, type Move } from "./moves";
import { GUIDE } from "./muscles";

/** A week of training made from three answers, and what to put on the bar today. */
export type Aim = "size" | "strength" | "start";
export interface Setup { days: 2 | 3 | 4 | 5 | 6; kit: Kit; aim: Aim }
export const AIMS: [Aim, string][] = [["start", "Get going"], ["size", "Build muscle"], ["strength", "Get stronger"]];
export interface Slot { move: Move; sets: number; reps: [number, number]; rest: number }
export interface Day { name: string; slots: Slot[] }

const PUSH: Muscle[] = ["chest", "deltoids", "chest", "deltoids", "triceps", "triceps"], PULL: Muscle[] = ["upper-back", "upper-back", "trapezius", "deltoids", "biceps", "biceps"], LEGS: Muscle[] = ["quadriceps", "hamstring", "gluteal", "quadriceps", "hamstring", "calves", "abs"];
const UPPER: Muscle[] = ["chest", "upper-back", "deltoids", "upper-back", "chest", "triceps", "biceps"], LOWER: Muscle[] = ["quadriceps", "hamstring", "gluteal", "quadriceps", "hamstring", "calves", "abs"];
const FULL_A: Muscle[] = ["quadriceps", "chest", "upper-back", "hamstring", "deltoids", "abs"], FULL_B: Muscle[] = ["hamstring", "deltoids", "upper-back", "quadriceps", "chest", "biceps", "triceps"], FULL_C: Muscle[] = ["gluteal", "upper-back", "chest", "quadriceps", "deltoids", "calves", "abs"];
const WEEKS: Record<Setup["days"], [string, Muscle[]][]> = {
  2: [["Full body A", FULL_A], ["Full body B", FULL_B]], 3: [["Full body A", FULL_A], ["Full body B", FULL_B], ["Full body C", FULL_C]],
  4: [["Upper A", UPPER], ["Lower A", LOWER], ["Upper B", UPPER], ["Lower B", LOWER]], 5: [["Upper", UPPER], ["Lower", LOWER], ["Push", PUSH], ["Pull", PULL], ["Legs", LEGS]],
  6: [["Push A", PUSH], ["Pull A", PULL], ["Legs A", LEGS], ["Push B", PUSH], ["Pull B", PULL], ["Legs B", LEGS]],
};
const RANK: Record<Kit, number> = { gym: 0, bells: 1, none: 2 };

/** Each time a muscle comes round it gets the next of its lifts, so the week covers it from more than one side. */
export function planOf(s: Setup): Day[] {
  const round = new Map<Muscle, number>();
  return WEEKS[s.days].map(([name, of]) => {
    const used = new Set<string>();
    const slots = of.map((muscle): Slot | null => {
      const all = MOVES.filter((m) => m.muscle === muscle && canDo(m, s.kit)), near = s.kit === "gym" ? 0 : s.kit === "bells" ? 1 : 2;
      // The best kit there is, compounds before the small lifts. For beginners, nothing that needs a year behind it.
      const list = all.filter((m) => !(s.aim === "start" && /Nordic|Deadlift$|Bulgarian|Copenhagen/.test(m.name))).sort((a, b) => Number(!!b.big) - Number(!!a.big) || Math.abs(RANK[a.kit] - near) - Math.abs(RANK[b.kit] - near));
      const at = round.get(muscle) ?? 0, move = list.length ? [...list.slice(at % list.length), ...list.slice(0, at % list.length)].find((m) => !used.has(m.name)) : undefined;
      if (!move) return null;
      round.set(muscle, at + 1); used.add(move.name);
      const heavy = s.aim === "strength" && move.big && move.kit === "gym";
      return { move, sets: s.aim === "start" ? 2 : heavy ? 4 : 3, reps: heavy ? [3, 6] : move.reps, rest: heavy ? 180 : move.big ? 120 : 75 };
    }).filter((x): x is Slot => !!x);
    // Heavy things first, while you are fresh.
    return { name, slots: slots.sort((a, b) => Number(!!b.move.big) - Number(!!a.move.big)) };
  });
}
export const minutesFor = (d: Day): number => Math.round(d.slots.reduce((a, x) => a + x.sets * (x.rest + 40), 0) / 60 / 5) * 5 + 5;
/** What the week comes to for each muscle, counted the way the log counts it. */
export const setsIn = (days: Day[]) => worked(days.map((d) => ({ title: d.name, exercises: d.slots.map((s) => ({ name: s.move.name, sets: s.sets, topSetKg: null })) })));

/** No day yet, while the log is still on its way, is no day n days ago either. */
const ago = (day: string, n: number) => !day ? "" : new Date(Date.parse(`${day}T00:00:00Z`) - n * 86_400_000).toISOString().slice(0, 10);
/** The one to do today: the one you have started, or the one whose muscles have waited longest. */
export function nextDay(days: Day[], sessions: Session[], today: string): number {
  const now = sessions.find((s) => s.day === today && s.exercises.length);
  if (now) {
    const did = new Set(now.exercises.map((e) => e.name.toLowerCase()));
    const hit = days.map((d) => d.slots.filter((x) => did.has(x.move.name.toLowerCase())).length), top = Math.max(...hit);
    if (top > 0) return hit.indexOf(top);
  }
  const last = new Map<Muscle, string>(), lift = new Map<string, string>();
  for (const s of sessions) { if (s.day >= today) continue; for (const m of Object.keys(worked([s])) as Muscle[]) if ((last.get(m) ?? "") < s.day) last.set(m, s.day); for (const e of s.exercises) if ((lift.get(e.name.toLowerCase()) ?? "") < s.day) lift.set(e.name.toLowerCase(), s.day); }
  const waited = (d: string | undefined) => (d ? Math.min(14, (Date.parse(today) - Date.parse(d)) / 86_400_000) : 14);
  // The muscles say whether it is rested. The lifts themselves tell day A from day B.
  const score = days.map((d) => d.slots.reduce((a, x) => a + Math.min(4, waited(last.get(x.move.muscle))) + waited(lift.get(x.move.name.toLowerCase())) / 2, 0) / d.slots.length);
  return score.indexOf(Math.max(...score));
}

export interface Next { kg: number | null; reps: number; why: string }
/** Something to put in the box before there is a last time: an empty bar, or a light pair. */
const startAt = (m: Move): number | null => (m.kit === "none" || /chin-up|pull-up|dip|raise|plank|nordic|back extension/i.test(m.name) ? null : m.kit === "bells" ? 6 : 20);
const LEGS_BIG = /squat|deadlift|leg press|hip thrust/i;
/** Add a rep until you reach the top of the range, then add weight and start again at the bottom. */
export function nextSet(s: Slot, known: Lift[]): Next {
  const l = known.find((k) => k.name.toLowerCase() === s.move.name.toLowerCase()), [lo, hi] = s.reps;
  if (!l) return { kg: startAt(s.move), reps: lo, why: s.move.kit === "none" ? "First time. Stop with two left in you." : "First time. Start light and leave two in you." };
  const kg = l.last.kg, reps = l.last.reps;
  if (!reps) return { kg: kg || null, reps: lo, why: kg ? `${kg} kg last time.` : "Same as last time, one more if you can." };
  if (reps >= hi) return kg ? { kg: kg + (LEGS_BIG.test(s.move.name) && s.move.kit === "gym" ? 5 : 2.5), reps: lo, why: `You did ${kg} kg for ${reps}. Time to go up.` } : { kg: null, reps: reps + 1, why: `${reps} last time. Slow it down, or pick a harder version.` };
  return { kg: kg || null, reps: Math.min(hi, Math.max(lo, reps + 1)), why: `${kg ? `${kg} kg for ` : ""}${reps} last time. One more.` };
}

/** Each muscle against what it wants in a week. The furthest behind comes first. */
export function week(sessions: Session[], today: string, back = 0): { muscle: Muscle; sets: number; want: [number, number] }[] {
  const to = ago(today, back * 7), from = ago(to, 6), w = worked(sessions.filter((s) => s.day >= from && s.day <= to));
  return (Object.keys(GUIDE) as Muscle[]).map((muscle) => ({ muscle, sets: w[muscle] ?? 0, want: GUIDE[muscle].week }));
}
export const trend = (sessions: Session[], today: string, muscle: Muscle, weeks = 10): { at: string; sets: number }[] =>
  Array.from({ length: weeks }, (_, i) => { const back = weeks - 1 - i; return { at: ago(today, back * 7), sets: week(sessions, today, back).find((x) => x.muscle === muscle)!.sets }; });

/** One sentence on the week, for the top of the page and for the coach. */
export function sayWeek(sessions: Session[], today: string): string {
  const w = week(sessions, today), did = w.filter((x) => x.sets > 0), big: Muscle[] = ["chest", "upper-back", "deltoids", "quadriceps", "hamstring", "gluteal"];
  if (!did.length) return "Nothing trained in the last seven days.";
  const short = w.filter((x) => big.includes(x.muscle) && x.sets < x.want[0] / 2).map((x) => MUSCLE_NAMES[x.muscle]);
  const n = new Set(sessions.filter((s) => s.day >= ago(today, 6) && s.day <= today).map((s) => s.day)).size;
  const some = short.length > 2 ? `${short.slice(0, -1).join(", ")} and ${short.at(-1)}` : short.join(" and ");
  return `${n} day${n === 1 ? "" : "s"} trained in the last seven. ${!short.length ? "Every big muscle has had its share." : short.length > 3 ? `Most of you could do with more, ${short.slice(0, 2).join(" and ")} first.` : `Your ${some} could do with more.`}`;
}
export { moveNamed };
