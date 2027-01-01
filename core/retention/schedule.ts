import { fsrs, State, type Card as Kept, type Grade } from "ts-fsrs";

/**
 * When a thing should come back.
 *
 * FSRS keeps two numbers for each: how long it takes for the chance of
 * recalling it to fall to nine in ten, and how hard it is. It asks again at
 * that moment. It took over from SM-2, whose cards are read as they stand:
 * an SM-2 interval is the same thing as that first number, near enough.
 *
 * Flashcards and the Explain page share this. Two of them would be two things
 * to get wrong.
 */
export const MAX_INTERVAL_DAYS = 365;
const DAY = 86_400_000;
const f = fsrs({ request_retention: 0.9, maximum_interval: MAX_INTERVAL_DAYS, enable_fuzz: false, enable_short_term: false });

export interface Memory {
  stability: number;
  /** From 1, easy, to 10. */
  difficulty: number;
  reps: number; lapses: number;
  /** When it was last asked. */
  last: string;
}
/** What a row may hold. The first three are SM-2's, and `dueAt` is the one thing both keep. */
export interface Row extends Partial<Memory> { ease?: number; interval?: number; dueAt?: string }

const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const time = (v: unknown): number | null => { const t = typeof v === "string" ? Date.parse(v) : NaN; return Number.isFinite(t) ? t : null; };

/** What is known about it, or null for one never answered. A damaged row is read for what is left of it. */
export function memoryOf(row: Row, now = new Date()): Memory | null {
  const s = num(row.stability, 0.1, 36_500), reps = Math.round(num(row.reps, 0, 10_000) ?? 0), lapses = Math.round(num(row.lapses, 0, 10_000) ?? 0);
  const interval = num(row.interval, 0, 36_500) ?? 0, due = time(row.dueAt);
  // Nothing is asked in the future, whatever a clock that was wrong wrote down.
  const last = new Date(Math.min(now.getTime(), time(row.last) ?? (due ?? now.getTime()) - interval * DAY)).toISOString();
  if (s !== null) return { stability: s, difficulty: num(row.difficulty, 1, 10) ?? 5, reps, lapses, last };
  if (!interval) return null;
  // SM-2's ease went from 1.3, hard, to about 3, easy, and started at 2.5.
  return { stability: Math.max(0.5, interval), difficulty: Math.min(10, Math.max(1, 5 + (2.5 - (num(row.ease, 1.3, 4) ?? 2.5)) * 4)), reps: Math.max(1, reps), lapses, last };
}

/** Below 3 it was not recalled; 3 was a struggle, 4 came, 5 came at once. Anything odd is the nearest of those, and no number at all is a miss. */
const gradeOf = (raw: number): Grade => { const g = Number.isFinite(raw) ? Math.round(raw) : 0; return (g < 3 ? 1 : g === 3 ? 2 : g === 4 ? 3 : 4) as Grade; };

export function schedule(row: Row, raw: number, now = new Date()): Memory & { interval: number; dueInDays: number } {
  const m = memoryOf(row, now);
  const was: Kept = {
    due: now, stability: m?.stability ?? 0, difficulty: m?.difficulty ?? 0, elapsed_days: 0, scheduled_days: 0, learning_steps: 0,
    reps: m?.reps ?? 0, lapses: m?.lapses ?? 0, state: m ? State.Review : State.New, ...(m ? { last_review: new Date(m.last) } : {}),
  };
  const { card } = f.next(was, now, gradeOf(raw));
  // One that was missed is asked tomorrow, whatever is left of it.
  const days = raw < 3 || !Number.isFinite(raw) ? 1 : Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(card.scheduled_days) || 1));
  return { stability: card.stability, difficulty: card.difficulty, reps: card.reps, lapses: card.lapses, last: now.toISOString(), interval: days, dueInDays: days };
}

/** Days until it is back, for each answer that can be given: again, hard, good, easy. */
export const ahead = (row: Row, now = new Date()): [number, number, number, number] => [2, 3, 4, 5].map((g) => schedule(row, g, now).dueInDays) as [number, number, number, number];

/** The chance of recalling it now, 0 to 1. Nothing for one never answered. */
export function chance(row: Row, now = new Date()): number | null {
  const m = memoryOf(row, now);
  return m ? f.forgetting_curve(Math.max(0, (now.getTime() - Date.parse(m.last)) / DAY), m.stability) : null;
}

export interface Deck { total: number; due: number; fresh: number; /** Of those answered before, the share known now. */ known: number | null; week: number[] }
/** The whole pile: how much of it is known, and how many come back on each of the next seven days. */
export function deck(rows: Row[], now = new Date(), dayOf: (d: Date) => string = (d) => d.toISOString().slice(0, 10)): Deck {
  const chances = rows.map((r) => chance(r, now)).filter((c): c is number => c !== null), at = now.getTime();
  const days = Array.from({ length: 7 }, (_, i) => dayOf(new Date(at + i * DAY))), week = days.map(() => 0);
  let due = 0;
  for (const r of rows) {
    const t = time(r.dueAt); if (t === null || t <= at) { due++; week[0]++; continue; }
    const i = days.indexOf(dayOf(new Date(t))); if (i >= 0) week[i]++;
  }
  return { total: rows.length, due, fresh: rows.length - chances.length, known: chances.length ? chances.reduce((a, b) => a + b, 0) / chances.length : null, week };
}
