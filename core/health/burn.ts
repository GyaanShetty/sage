import { restingOf, type Facts } from "@/core/fitness/food";

/**
 * What the day has burned.
 *
 * Three parts: lying still, walking about, and training. A phone that sends
 * its own active figure is believed, unless the steps and the workouts written
 * down here already come to more, because a phone left in a locker sees none
 * of the gym. The larger of the two is used and never the sum, so nothing is
 * counted twice.
 *
 * Google Fit gives one figure for the lot, rest included. The rest is taken
 * off it to compare like with like, and without a height and an age to work
 * the rest out from, its figure is the day's total as it stands.
 */
export interface Moved { kind: string; minutes: number; how: "easy" | "moderate" | "hard"; kcal: number | null }
export interface Burn { rest: number | null; /** Of a whole day's rest. */ restDay: number | null; walk: number; train: number; active: number; total: number | null; from: "phone" | "sums" | "none" }

/** Times the cost of sitting still, for easy, middling and hard. Round figures from the 2024 Compendium of Physical Activities. */
const COST: [RegExp, [number, number, number]][] = [
  [/run|jog|sprint|treadmill/i, [7, 9, 11]], [/walk/i, [3, 3.8, 4.8]], [/hike|trek/i, [5, 6, 7.5]], [/cycl|bike|spin|ride/i, [5, 7, 10]], [/swim/i, [5, 7, 9.5]],
  [/yoga|pilates|stretch|joints/i, [2.3, 3, 4]], [/sport|football|cricket|badminton|tennis|basketball/i, [5, 7, 9]], [/row/i, [5, 7, 10]],
];
const LIFTING: [number, number, number] = [3.5, 5, 6];
const at = { easy: 0, moderate: 1, hard: 2 } as const;
/** Above what the body would have used anyway, which is already in the resting part. */
export const costOf = (m: Moved, kg: number): number => m.kcal ?? (((COST.find(([re]) => re.test(m.kind))?.[1] ?? LIFTING)[at[m.how]] - 1) * kg * Math.min(m.minutes, 360)) / 60;

const ON_FOOT = /run|jog|walk|hike|trek|treadmill/i;
export function burnOf(d: { facts: Facts; kg: number | null; year: number; steps: number | null; distanceKm: number | null; phone: number | null; /** What a phone says the day has burned, rest included. */ phoneAll?: number | null; moved: Moved[]; /** How much of the day has gone, 0 to 1. */ gone: number }): Burn {
  const kg = d.kg ?? d.facts.weightKg, restDay = restingOf({ ...d.facts, weightKg: kg }, d.year), rest = restDay === null ? null : Math.round(restDay * d.gone);
  let walk = 0, train = 0;
  if (kg) {
    train = d.moved.reduce((a, m) => a + costOf(m, kg), 0);
    // The steps of a run are in the run already.
    const steps = Math.max(0, (d.steps ?? 0) - d.moved.filter((m) => ON_FOOT.test(m.kind)).reduce((a, m) => a + m.minutes * (/run|jog|sprint|treadmill/i.test(m.kind) ? 160 : 105), 0));
    const km = d.steps && d.distanceKm ? d.distanceKm * (steps / d.steps) : (steps * (d.facts.heightCm ?? 168) * 0.00000414);
    walk = km * kg * 0.53;
  }
  const sums = Math.round(walk) + Math.round(train), phone = Math.round(Math.max(d.phone ?? 0, rest === null ? 0 : (d.phoneAll ?? 0) - rest)), active = Math.max(sums, phone);
  return { rest, restDay: restDay === null ? null : Math.round(restDay), walk: Math.round(walk), train: Math.round(train), active, total: rest === null ? (d.phoneAll ? Math.round(d.phoneAll) : null) : rest + active, from: !active ? "none" : phone >= sums ? "phone" : "sums" };
}
