/** Water, without the database: how much, by when, and when to say something. */
export interface Drink { id: string; ml: number; at: string; phone?: true }
export interface WaterSet { remind: boolean; /** Hours of the day, in between which you drink. */ from: number; to: number; cups: number[] }
export const WATER: WaterSet = { remind: false, from: 8, to: 22, cups: [250, 500, 750] };

export function tidyWater(v: unknown): WaterSet {
  const b = (v ?? {}) as Partial<Record<keyof WaterSet, unknown>>, hour = (x: unknown, or: number) => (Number.isInteger(x) && (x as number) >= 0 && (x as number) <= 24 ? (x as number) : or);
  const from = hour(b.from, WATER.from), to = hour(b.to, WATER.to), cups = [...new Set((Array.isArray(b.cups) ? b.cups : []).map(Number).filter((n) => Number.isInteger(n) && n >= 30 && n <= 3000))].slice(0, 5);
  return { remind: b.remind === true, ...(to - from >= 4 ? { from, to } : { from: WATER.from, to: WATER.to }), cups: cups.length ? cups.sort((a, z) => a - z) : WATER.cups };
}

/** Where you would be now if you drank evenly through your day. */
export const paceOf = (goal: number, s: WaterSet, hour: number): number => Math.round(goal * Math.min(1, Math.max(0, (hour - s.from) / (s.to - s.from))));

/** About 30 ml for each kilo, and half a litre more for an hour's training. A starting point, never past four litres. */
export const suggestWater = (kg: number | null, trainedMin = 0): number | null => (kg ? Math.min(4000, Math.max(1500, Math.round((kg * 30 + (trainedMin / 60) * 500) / 50) * 50)) : null);

/** What to say, or nothing. Only when well behind, and never just after a drink. */
export function nudgeWater(d: { ml: number; goal: number; set: WaterSet; hour: number; sinceMin: number | null }): string | null {
  const { set, hour, ml, goal } = d;
  if (!set.remind || hour < set.from + 1 || hour >= set.to - 0.5 || ml >= goal || (d.sinceMin !== null && d.sinceMin < 75)) return null;
  const short = paceOf(goal, set, hour) - ml;
  return short < goal * 0.12 ? null : `${litres(ml)} of ${litres(goal)} so far. A glass now keeps you on track.`;
}
export const litres = (ml: number): string => `${(ml / 1000).toFixed(2).replace(/\.?0+$/, "")} l`;
