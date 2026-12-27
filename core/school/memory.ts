import { LESSONS, type Lesson } from "./course";

/**
 * What has been learned, and how much of it is still there.
 *
 * A lesson is passed with at least two of three right. Each pass in a row
 * pushes the next look further out, and a miss brings it back to tomorrow.
 * Between looks it fades, which is what dims a star on the map: `held` is 1 on
 * the day it was passed and 0.6 on the day it falls due.
 */

export interface Check { lesson: string; right: number; of: number; at: string }
export interface Held { lesson: string; streak: number; last: string; due: string; held: number; passed: boolean; tries: number }

export const GAPS = [1, 3, 7, 16, 35, 80, 180];
const DAY = 86_400_000;
const AT_DUE = 0.6;

export const isPass = (c: { right: number; of: number }): boolean => c.of > 0 && c.right / c.of >= 2 / 3 - 1e-9;

export function heldOf(checks: Check[], now = Date.now()): Map<string, Held> {
  const out = new Map<string, Held>();
  for (const c of [...checks].sort((a, b) => a.at.localeCompare(b.at))) {
    const was = out.get(c.lesson), at = Date.parse(c.at);
    if (!Number.isFinite(at)) continue;
    const pass = isPass(c);
    // Passing it again the same afternoon is not evidence it will be there in a month.
    const early = was?.passed && pass && at < Date.parse(was.due) - DAY / 2;
    const streak = !pass ? 0 : early ? was.streak : (was?.streak ?? 0) + 1;
    const gap = pass ? GAPS[Math.min(streak, GAPS.length) - 1] : 1;
    out.set(c.lesson, { lesson: c.lesson, streak, last: c.at, due: new Date(at + gap * DAY).toISOString(), held: 0, passed: pass, tries: (was?.tries ?? 0) + 1 });
  }
  for (const h of out.values()) {
    const gap = Date.parse(h.due) - Date.parse(h.last), gone = Math.max(0, now - Date.parse(h.last));
    h.held = h.passed ? AT_DUE ** (gone / gap) : 0.15;
  }
  return out;
}

export interface Progress { learned: number; total: number; due: Lesson[]; next: Lesson | null; days: number }

/** What to do next: what is slipping first, then the first new lesson whose groundwork is laid. */
export function progress(held: Map<string, Held>, checks: Check[], now = Date.now()): Progress {
  const due = LESSONS.filter((l) => { const h = held.get(l.id); return h && Date.parse(h.due) <= now; })
    .sort((a, b) => held.get(a.id)!.held - held.get(b.id)!.held);
  const known = (id: string) => held.get(id)?.passed === true;
  const fresh = LESSONS.filter((l) => !held.has(l.id));
  const day = (t: number) => Math.floor((t + 5.5 * 3_600_000) / DAY);
  const days = new Set(checks.map((c) => day(Date.parse(c.at))));
  let run = 0;
  for (let d = days.has(day(now)) ? day(now) : day(now) - 1; days.has(d); d--) run++;
  return {
    learned: [...held.values()].filter((h) => h.passed).length, total: LESSONS.length, due,
    next: due[0] ?? fresh.find((l) => l.after.every(known)) ?? fresh[0] ?? null, days: run,
  };
}
