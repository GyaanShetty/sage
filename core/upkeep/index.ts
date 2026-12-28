import { addDays } from "@/core/habits";

/**
 * Things that need coming back to: people to keep in touch with, and jobs
 * around the house.
 *
 * They are the same sum. Something should happen every so many days, a mark is
 * a day it did, and what is late follows from the two. A house job can also
 * happen once, by a date. Pure: the rows are in ./store.
 */

export type Side = "people" | "house";
export const SIDES: Side[] = ["people", "house"];

export interface Thing {
  id: string; name: string;
  /** Days between one time and the next. Nought means there is no rhythm. */
  every: number;
  /** The day it was written down. */
  at: string;
  /** Who they are, or which room. */
  tag?: string;
  note?: string;
  /** MM-DD, people only. */
  birthday?: string;
  /** For a job that happens once. */
  due?: string;
}
export interface Mark { thing: string; day: string; how?: string }

export interface State extends Thing {
  days: string[]; last: string | null; next: string | null;
  /** Days until it is wanted. Negative is late, null is never. */
  left: number | null;
  /** A one-off that has been done. */
  over: boolean;
  /** Days to the next birthday. */
  cake: number | null;
}

const DAY = 86_400_000;
export const gap = (from: string, to: string): number => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY);

/** Days until a MM-DD comes round. 29 February is kept on the 28th in a short year. */
export function untilBirthday(mmdd: string, today: string): number | null {
  if (!/^\d\d-\d\d$/.test(mmdd)) return null;
  for (const y of [Number(today.slice(0, 4)), Number(today.slice(0, 4)) + 1]) {
    const day = mmdd === "02-29" && new Date(Date.UTC(y, 1, 29)).getUTCMonth() !== 1 ? `${y}-02-28` : `${y}-${mmdd}`;
    const n = gap(today, day);
    if (n >= 0) return n;
  }
  return null;
}

export function assess(t: Thing, marks: Mark[], today: string): State {
  const days = [...new Set(marks.filter((m) => m.thing === t.id && m.day <= today).map((m) => m.day))].sort();
  const last = days[days.length - 1] ?? null;
  const once = !t.every && !!t.due;
  const next = once ? (last ? null : t.due!) : t.every ? (last ? addDays(last, t.every) : t.at) : null;
  return { ...t, days, last, next, left: next ? gap(today, next) : null, over: once && !!last, cake: t.birthday ? untilBirthday(t.birthday, today) : null };
}

/** The most pressing first, then what has no date, then what is over. */
export const byNeed = (a: State, b: State): number =>
  Number(a.over) - Number(b.over) || (a.left ?? 1e6) - (b.left ?? 1e6) || a.name.localeCompare(b.name);

/** On one day: how many things were in hand, out of how many there were. */
export function inHand(all: State[], day: string): [number, number] | null {
  let got = 0, of = 0;
  for (const t of all) {
    if (t.every) {
      const from = t.days[0] && t.days[0] < t.at ? t.days[0] : t.at;
      if (day < from) continue;
      const last = [...t.days].reverse().find((d) => d <= day);
      of++;
      // Written down today and never done: due, but not yet late.
      if (last ? gap(last, day) <= t.every : day === t.at) got++;
    } else if (t.due) {
      const done = t.days[0];
      if (done ? day !== done && !(day > t.due && day < done) : day <= t.due) continue;
      of++;
      if (done === day) got++;
    }
  }
  return of ? [got, of] : null;
}

export const sayEvery = (n: number): string => (n === 1 ? "every day" : n === 7 ? "every week" : n === 14 ? "every two weeks" : n === 30 ? "every month" : n === 90 ? "every three months" : n === 180 ? "twice a year" : n === 365 ? "every year" : `every ${n} days`);
export const RHYTHMS: Record<Side, number[]> = { people: [7, 14, 30, 90, 180, 365], house: [1, 7, 14, 30, 90, 180, 365] };

const DATE = /^\d{4}-\d\d-\d\d$/;
const real = (d: string) => DATE.test(d) && Number.isFinite(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);

/** What was typed, made safe to keep, or the reason it can't be. */
export function tidy(side: Side, raw: Record<string, unknown>, today: string): Omit<Thing, "id" | "at"> | string {
  const text = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : undefined);
  const name = text(raw.name, 60);
  if (!name) return side === "people" ? "Who is it?" : "What needs doing?";
  const every = Math.round(Number(raw.every ?? 0));
  if (!Number.isFinite(every) || every < 0 || every > 1100) return "How often isn't a number of days.";
  const due = side === "house" && !every ? text(raw.due, 10) : undefined;
  if (due && !real(due)) return "That date doesn't exist.";
  let birthday = side === "people" ? text(raw.birthday, 10) : undefined;
  // A date field gives a year as well. Only the day is wanted.
  if (birthday && DATE.test(birthday)) { if (!real(birthday)) return "That birthday doesn't exist."; birthday = birthday.slice(5); }
  if (birthday && !real(`2024-${birthday}`)) return "That birthday doesn't exist.";
  return { name, every: due ? 0 : every, due: side === "house" && !every ? due ?? today : undefined, birthday, tag: text(raw.tag, 40), note: text(raw.note, 400) };
}
