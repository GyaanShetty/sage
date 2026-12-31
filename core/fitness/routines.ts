import { MUSCLE_NAMES, type Muscle, type Past, type SetKind, type SetLog } from "@/core/health/lift";
import type { Day } from "./plan";
import { liftNamed, muscleFor } from "./catalogue";

/**
 * Your own workouts, and one while it is going on.
 *
 * A routine and a workout under way are the same list of lifts and sets. The
 * only difference is that a set which has been done carries the time it was.
 */
export interface PlanSet { kind?: SetKind; kg: number | null; reps: number | null; /** When it was done. */ at?: string }
export interface Item { key: string; lift: string; on?: Muscle; secs?: true; rest: number; note?: string; /** Done back to back with the next one. */ pair?: true; sets: PlanSet[] }
export interface Routine { id: string; name: string; items: Item[] }
/** `week` runs from Monday, a routine's id to a day. */
export interface Routines { list: Routine[]; week: (string | null)[] }
export interface Live { day: string; start: string; name: string; from?: string; note?: string; items: Item[] }
export const NONE: Routines = { list: [], week: [null, null, null, null, null, null, null] };

type Bag = Record<string, unknown>;
const text = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const between = (v: unknown, lo: number, hi: number) => (v === null || v === undefined || v === "" ? null : Number(v) >= lo && Number(v) <= hi ? Number(v) : null);
const id = (v: unknown) => (/^[\w-]{4,40}$/.test(String(v)) ? String(v) : crypto.randomUUID());

export function tidyItems(raw: unknown, done = false): Item[] {
  return (Array.isArray(raw) ? raw : []).slice(0, 30).flatMap((x: Bag): Item[] => {
    const lift = text(x?.lift, 60); if (!lift) return [];
    const secs = x.secs === true, said = typeof x.on === "string" && Object.hasOwn(MUSCLE_NAMES, x.on) ? (x.on as Muscle) : undefined, on = muscleFor(lift, said), note = text(x.note, 200);
    const sets = (Array.isArray(x.sets) ? x.sets : []).slice(0, 20).map((s: Bag): PlanSet => {
      const kg = between(s?.kg, 0, 600), reps = between(s?.reps, 1, secs ? 3600 : 200);
      return { ...(["w", "d", "f"].includes(s?.kind as string) ? { kind: s.kind as SetKind } : {}), kg: kg === null ? null : Math.round(kg * 100) / 100, reps: reps === null ? null : Math.round(reps), ...(done && Number.isFinite(Date.parse(String(s?.at))) ? { at: String(s.at) } : {}) };
    });
    return [{ key: id(x.key), lift, ...(on ? { on } : {}), ...(secs ? { secs: true as const } : {}), rest: Math.round(between(x.rest, 0, 900) ?? 120), ...(note ? { note } : {}), ...(x.pair === true ? { pair: true as const } : {}), sets: sets.length ? sets : [{ kg: null, reps: null }] }];
  });
}
export function tidyRoutines(raw: unknown): Routines {
  const b = (raw ?? {}) as Bag, seen = new Set<string>();
  const list = (Array.isArray(b.list) ? b.list : []).slice(0, 40).flatMap((r: Bag): Routine[] => { const n = text(r?.name, 60), i = id(r?.id); if (!n || seen.has(i)) return []; seen.add(i); return [{ id: i, name: n, items: tidyItems(r.items) }]; });
  const w = Array.isArray(b.week) ? b.week : [];
  return { list, week: Array.from({ length: 7 }, (_, i) => (typeof w[i] === "string" && seen.has(w[i] as string) ? (w[i] as string) : null)) };
}

export const itemOf = (lift: string, on?: Muscle, sets = 3): Item => {
  const l = liftNamed(lift), m = muscleFor(lift, on);
  return { key: crypto.randomUUID(), lift, ...(m ? { on: m } : {}), ...(l?.secs ? { secs: true as const } : {}), rest: 120, sets: Array.from({ length: sets }, () => ({ kg: null, reps: null })) };
};
/** One of SAGE's days, to change as you like. */
export const routineFrom = (d: Day): Routine => ({ id: crypto.randomUUID(), name: d.name, items: d.slots.map((s) => ({ ...itemOf(s.move.name), rest: s.rest, ...(s.move.secs ? { secs: true as const } : {}), sets: Array.from({ length: s.sets }, () => ({ kg: null, reps: s.reps[0] })) })) });

/** A workout about to start. What isn't written in the routine comes from the last time each lift was done. */
export function begin(r: { id?: string; name: string; items: Item[] }, day: string, last: (lift: string) => Past | null, now = new Date().toISOString()): Live {
  return { day, start: now, name: r.name, ...(r.id ? { from: r.id } : {}), items: r.items.map((i) => ({ ...i, key: crypto.randomUUID(), sets: fill(i.sets, last(i.lift)) })) };
}
/** Set against set, a warm-up with a warm-up. Past the end of last time, its last set again. */
export function lastSet(sets: { kind?: SetKind }[], i: number, was: Past | null): { kg: number; reps: number } | null {
  if (!was) return null;
  const warm = sets[i]?.kind === "w", same = was.sets.filter((s) => (s.kind === "w") === warm), n = sets.slice(0, i).filter((s) => (s.kind === "w") === warm).length;
  if (same.length) return same[Math.min(n, same.length - 1)];
  return !warm && was.top ? { kg: was.top, reps: 0 } : null;
}
const fill = (sets: PlanSet[], was: Past | null): PlanSet[] => sets.map((s, i) => { const l = lastSet(sets, i, was); return { ...(s.kind ? { kind: s.kind } : {}), kg: s.kg ?? l?.kg ?? null, reps: s.reps ?? (l?.reps || null) }; });

const ticked = (l: Live) => l.items.flatMap((i) => i.sets.flatMap((s): SetLog[] => (s.at ? [{ lift: i.lift, kg: s.kg ?? 0, reps: s.reps ?? 1, at: s.at, ...(s.kind ? { kind: s.kind } : {}), ...(i.secs ? { secs: true as const } : {}), ...(i.on ? { on: i.on } : {}) }] : [])));
/** The day's sets with this workout's as they now stand, and anything logged another way left alone. */
export function fold(log: SetLog[], was: Live | null, now: Live | null): SetLog[] {
  const old = new Set(was ? ticked(was).map((s) => s.at) : []), mine = now ? ticked(now) : [];
  return [...log.filter((s) => !old.has(s.at) && !mine.some((m) => m.at === s.at)), ...mine].sort((a, b) => a.at.localeCompare(b.at));
}
export interface Sum { minutes: number; sets: number; left: number; volume: number }
export function sumOf(l: Live, now = Date.now()): Sum {
  const real = ticked(l).filter((s) => s.kind !== "w");
  return { minutes: Math.max(1, Math.round((now - Date.parse(l.start)) / 60_000)), sets: real.length, left: l.items.reduce((a, i) => a + i.sets.filter((s) => !s.at).length, 0), volume: Math.round(real.reduce((a, s) => a + (s.secs ? 0 : s.kg * s.reps), 0)) };
}
/** What was done, as a routine to do again. */
export const undone = (s: PlanSet): PlanSet => { const x = { ...s }; delete x.at; return x; };
export const asItems = (l: { items: Item[] }): Item[] => l.items.map((i) => ({ ...i, key: crypto.randomUUID(), sets: i.sets.map(undone) }));
/** A day already done, as lifts and sets that can be changed. */
export function itemsOf(log: SetLog[]): Item[] {
  const by = new Map<string, Item>();
  for (const s of log) { const i = by.get(s.lift) ?? { ...itemOf(s.lift, s.on), ...(s.secs ? { secs: true as const } : {}), sets: [] }; i.sets.push({ kg: s.kg, reps: s.reps, at: s.at, ...(s.kind ? { kind: s.kind } : {}) }); by.set(s.lift, i); }
  return [...by.values()];
}
export const logOf = (items: Item[], day: string): SetLog[] => fold([], null, { day, start: "", name: "", items });
export const restAfter = (items: Item[], i: number): number => (items[i].pair && items[i + 1] ? 0 : items[i].rest);
export const sayRoutine = (r: Routine): string => r.items.map((i) => `${i.sets.filter((s) => s.kind !== "w").length} × ${i.lift}`).join(", ");
export const minutesOf = (r: Routine): number => Math.max(5, Math.round(r.items.reduce((a, i, n) => a + i.sets.length * (40 + restAfter(r.items, n)), 0) / 300) * 5);
/** Monday is 0. */
export const weekday = (day: string): number => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7;
export const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
