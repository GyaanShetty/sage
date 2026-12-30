/**
 * Loose tasks, put into the holes in a day.
 *
 * What goes first and how long it takes can come from the model. Where it goes
 * is worked out here, because a plan with two things at once is worse than none.
 */
export interface Loose { id: string; title: string; priority: number; /** YYYY-MM-DD, if it has one. */ due: string | null }
export interface Wish { id: string; minutes: number; part?: "morning" | "afternoon" | "evening" | "any" }
/** Minutes past midnight. */
export interface Stretch { from: number; to: number }
export interface Placed { id: string; title: string; from: number; minutes: number; due: string | null }
export interface Fitted { placed: Placed[]; left: { id: string; title: string }[] }

export const DAY_FROM = 8 * 60, DAY_TO = 22 * 60;
const BREATH = 10, STEP = 15, MOST = 8;
const PART = { morning: [0, 12 * 60], afternoon: [12 * 60, 17 * 60], evening: [17 * 60, 24 * 60], any: [0, 24 * 60] } as const;
const up = (n: number) => Math.ceil(n / STEP) * STEP;

/** Late first, then what is due that day, then by how much it matters. */
export function byRule(tasks: Loose[], day: string): Wish[] {
  const rank = (t: Loose) => (t.due && t.due < day ? 0 : t.due === day ? 1 : 2);
  return [...tasks].sort((a, b) => rank(a) - rank(b) || a.priority - b.priority || (a.due ?? "9").localeCompare(b.due ?? "9")).map((t) => ({ id: t.id, minutes: t.priority <= 1 ? 60 : 30 }));
}

/** The holes, once everything with a time has been taken out. */
export function holes(busy: Stretch[], from: number, to: number): Stretch[] {
  const out: Stretch[] = []; let at = from;
  for (const b of [...busy].sort((x, y) => x.from - y.from)) {
    if (b.to <= at || b.from >= to) continue;
    if (b.from - BREATH > at) out.push({ from: at, to: b.from - BREATH });
    at = Math.max(at, b.to + BREATH);
  }
  if (at < to) out.push({ from: at, to });
  return out;
}

export function fitDay(tasks: Loose[], wishes: Wish[], busy: Stretch[], now: number, end = DAY_TO): Fitted {
  const known = new Map(tasks.map((t) => [t.id, t])), placed: Placed[] = [], taken = [...busy];
  const order = wishes.filter((w, i) => known.has(w.id) && wishes.findIndex((x) => x.id === w.id) === i);
  for (const w of order.slice(0, MOST)) {
    const t = known.get(w.id)!, minutes = Math.max(STEP, Math.min(180, up(Number.isFinite(w.minutes) ? w.minutes : 30)));
    const free = holes(taken, up(Math.max(now, DAY_FROM)), end), [a, b] = PART[w.part ?? "any"];
    const at = (lo: number, hi: number) => free.map((h) => up(Math.max(h.from, lo))).find((s, i) => s + minutes <= Math.min(free[i].to, end) && s < hi);
    // The part of the day it asked for, and failing that anywhere there is room.
    const from = at(a, b) ?? at(0, 24 * 60);
    if (from === undefined) continue;
    placed.push({ id: t.id, title: t.title, from, minutes, due: t.due });
    taken.push({ from, to: from + minutes });
  }
  const in_ = new Set(placed.map((p) => p.id));
  return { placed: placed.sort((x, y) => x.from - y.from), left: tasks.filter((t) => !in_.has(t.id)).map((t) => ({ id: t.id, title: t.title })) };
}
