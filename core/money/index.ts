import { addDays } from "@/core/habits";

/**
 * How much money there is, worked out and not typed in twice.
 *
 * A balance is said once, on a day, and from then on it moves by itself: what
 * comes in is added and what is spent is taken off. Saying it again corrects
 * it, and the difference between what was said and what the log expected is
 * money that was spent and never written down.
 *
 * Nothing here reads a database or asks a model. Every figure on the page is
 * one of these functions.
 */
export interface Mark { at: string; v: number }
export interface Account { id: string; name: string; kind: "bank" | "cash"; value: number; at: string; marks: Mark[]; main: boolean }
/** Money in is positive, money out negative. Without an account it is the main one's. */
export interface Flow { at: string; amount: number; account?: string }

export const SOURCES = ["salary", "stipend", "freelance", "sale", "gift", "refund", "interest", "other"] as const;
export type Source = (typeof SOURCES)[number];
export interface Income { id: string; amount: number; from: string; kind: Source; date: string; account?: string; /** Comes round every month. */ repeats: boolean }
export interface Spend { amount: number; merchant: string; date: string; recurring: boolean; account?: string }

/** Naming a day in a time zone is slow and the same few hundred are asked for ninety times over, so each is worked out once. */
const fmts = new Map<string, Intl.DateTimeFormat>(), named = new Map<string, string>();
function nameDay(at: string, tz: string): string {
  const k = `${tz}|${at}`, was = named.get(k);
  if (was) return was;
  let f = fmts.get(tz);
  if (!f) fmts.set(tz, (f = new Intl.DateTimeFormat("en-CA", { timeZone: tz })));
  const day = f.format(new Date(at));
  if (named.size > 20_000) named.clear();
  named.set(k, day);
  return day;
}
/** A day and nothing finer: typed as a date, or read off a receipt as midnight. */
const dayOnly = (at: string) => at.length <= 10 || /T00:00(:00(\.0+)?)?(Z|\+00:?00)?$/.test(at);
export const dayIn = (at: string, tz: string): string => (dayOnly(at) ? at.slice(0, 10) : nameDay(at, tz));

/** Did this happen after the balance was said? On the same day with no hour to it, the balance already knew. */
export function after(flow: string, mark: string, tz: string): boolean {
  if (dayOnly(flow) || dayOnly(mark)) return dayIn(flow, tz) > dayIn(mark, tz);
  return Date.parse(flow) > Date.parse(mark);
}

const mineOf = (a: Account, flows: Flow[]) => flows.filter((f) => (f.account ? f.account === a.id : a.main));

/** What is in it now. */
export function balance(a: Account, flows: Flow[], tz: string): number {
  return a.value + mineOf(a, flows).reduce((n, f) => (after(f.at, a.at, tz) ? n + f.amount : n), 0);
}

/** What was in it at the end of a day, from whichever balance was said nearest before it. */
export function onDay(a: Account, flows: Flow[], day: string, tz: string): number {
  const marks = [...(a.marks.length ? a.marks : [{ at: a.at, v: a.value }])].sort((x, y) => x.at.localeCompare(y.at));
  const from = marks.filter((m) => dayIn(m.at, tz) <= day).at(-1), mine = mineOf(a, flows);
  if (from) return from.v + mine.reduce((n, f) => (after(f.at, from.at, tz) && dayIn(f.at, tz) <= day ? n + f.amount : n), 0);
  // Before any was said: walk back from the first one.
  const first = marks[0];
  return first.v - mine.reduce((n, f) => (!after(f.at, first.at, tz) && dayIn(f.at, tz) > day ? n + f.amount : n), 0);
}

export interface Point { day: string; v: number }
export function past(accounts: Account[], flows: Flow[], today: string, days: number, tz: string): Point[] {
  if (!accounts.length) return [];
  // No further back than the log goes: a flat line before it is a guess.
  const oldest = flows.reduce((m, f) => { const d = dayIn(f.at, tz); return d < m ? d : m; }, accounts.reduce((m, a) => a.marks.concat({ at: a.at, v: 0 }).reduce((n, k) => { const d = dayIn(k.at, tz); return d < n ? d : n; }, m), today));
  const out: Point[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    if (day < oldest) continue;
    out.push({ day, v: Math.round(accounts.reduce((n, a) => n + onDay(a, flows, day, tz), 0)) });
  }
  return out;
}

export interface Burn {
  /** Rupees a day over the days counted, everything in. */
  daily: number;
  /** The same without what comes round every month. */
  loose: number;
  days: number;
  /** What comes round every month and the day it does. */
  bills: { name: string; amount: number; dom: number }[];
}

/** How fast it goes. Null until there is a week to go on. */
export function burn(spends: Spend[], today: string, tz: string, window = 30): Burn | null {
  const rows = spends.map((s) => ({ ...s, day: dayIn(s.date, tz) })).filter((s) => s.day <= today && s.amount > 0);
  if (!rows.length) return null;
  const first = rows.reduce((m, r) => (r.day < m ? r.day : m), today);
  const span = Math.round((Date.parse(today) - Date.parse(first)) / 86_400_000) + 1, days = Math.min(window, span);
  if (days < 7) return null;
  const since = addDays(today, -(days - 1)), near = rows.filter((r) => r.day >= since), sum = (xs: typeof rows) => xs.reduce((n, r) => n + r.amount, 0);
  const latest = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (r.recurring && r.day >= addDays(today, -40)) { const k = r.merchant.trim().toLowerCase(), was = latest.get(k); if (!was || r.day > was.day) latest.set(k, r); }
  return { daily: sum(near) / days, loose: sum(near.filter((r) => !r.recurring)) / days, days, bills: [...latest.values()].map((r) => ({ name: r.merchant, amount: r.amount, dom: Number(r.day.slice(8)) })) };
}

const lastDom = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate();
/** The 31st of a month that has none falls on its last day. */
const fallsOn = (day: string, dom: number) => Number(day.slice(8)) === Math.min(dom, lastDom(day));

export interface Ahead { line: Point[]; /** The day it reaches nothing, if it does within a year. */ dry: string | null; lowest: Point | null }

/** The same line carried on: the usual spending every day, bills and regular income on their own days. */
export function ahead(from: number, b: Burn, incomes: Income[], today: string, days: number, tz: string): Ahead {
  const regular = new Map<string, { amount: number; dom: number; day: string }>();
  for (const i of incomes) if (i.repeats) { const d = dayIn(i.date, tz), k = i.from.trim().toLowerCase(), was = regular.get(k); if (d >= addDays(today, -45) && (!was || d > was.day)) regular.set(k, { amount: i.amount, dom: Number(d.slice(8)), day: d }); }
  const line: Point[] = [{ day: today, v: Math.round(from) }];
  let v = from, dry: string | null = null, lowest: Point | null = null;
  for (let i = 1; i <= 365; i++) {
    const day = addDays(today, i);
    v -= b.loose;
    for (const x of b.bills) if (fallsOn(day, x.dom)) v -= x.amount;
    for (const x of regular.values()) if (fallsOn(day, x.dom)) v += x.amount;
    if (i <= days) { line.push({ day, v: Math.max(0, Math.round(v)) }); if (!lowest || v < lowest.v) lowest = { day, v: Math.round(v) }; }
    if (v <= 0) { dry = day; break; }
  }
  return { line, dry, lowest };
}

export interface Month { month: string; in: number; out: number; partial: boolean }
export function months(incomes: { amount: number; date: string }[], spends: { amount: number; date: string }[], today: string, back: number, tz: string): Month[] {
  const inn = new Map<string, number>(), out = new Map<string, number>();
  const add = (m: Map<string, number>, xs: { amount: number; date: string }[]) => { for (const x of xs) { const k = dayIn(x.date, tz).slice(0, 7); m.set(k, (m.get(k) ?? 0) + x.amount); } };
  add(inn, incomes); add(out, spends);
  const y = Number(today.slice(0, 4)), mo = Number(today.slice(5, 7)) - 1;
  const list = Array.from({ length: back }, (_, i) => new Date(Date.UTC(y, mo - (back - 1 - i), 1)).toISOString().slice(0, 7)).map((month) => ({ month, in: Math.round(inn.get(month) ?? 0), out: Math.round(out.get(month) ?? 0), partial: month === today.slice(0, 7) }));
  const first = list.findIndex((m) => m.in || m.out);
  // Six at least, so one month is not drawn as a wall.
  return first < 0 ? [] : list.slice(Math.min(first, Math.max(0, back - 6)));
}

export interface Purse {
  accounts: { id: string; name: string; kind: "bank" | "cash"; now: number; said: number; at: string; main: boolean }[];
  /** Null when no balance has been said. */
  total: number | null;
  /** This month so far. */
  came: number; went: number;
  burn: Burn | null; past: Point[]; ahead: Ahead | null;
  /** Whole days it lasts at this rate with nothing coming in. */
  lasts: number | null;
  months: Month[]; incomes: Income[];
}

/** Everything that moved, up to today, each against the account it belongs to. */
export function flowsOf(accounts: Account[], incomes: Income[], spends: Spend[], moves: { at: string; amount: number; from: string; to: string }[], today: string, tz: string): Flow[] {
  return [
    ...incomes.map((i) => ({ at: i.date, amount: i.amount, account: i.account })), ...spends.map((s) => ({ at: s.date, amount: -s.amount, account: s.account })),
    ...moves.flatMap((m) => [{ at: m.at, amount: -m.amount, account: m.from }, { at: m.at, amount: m.amount, account: m.to }]),
  ].filter((f) => dayIn(f.at, tz) <= today)
    // An account since removed: its money moved through the main one.
    .map((f) => (f.account && !accounts.some((a) => a.id === f.account) ? { ...f, account: undefined } : f));
}

export function purse(accounts: Account[], incomes: Income[], spends: Spend[], moves: { at: string; amount: number; from: string; to: string }[], today: string, tz: string): Purse {
  const flows = flowsOf(accounts, incomes, spends, moves, today, tz);
  const list = accounts.map((a) => ({ id: a.id, name: a.name, kind: a.kind, now: Math.round(balance(a, flows, tz)), said: a.value, at: a.at, main: a.main }));
  const total = list.length ? list.reduce((n, a) => n + a.now, 0) : null, b = burn(spends, today, tz), m = months(incomes, spends, today, 12, tz), here = m.at(-1);
  return {
    accounts: list, total, came: here?.in ?? 0, went: here?.out ?? 0, burn: b,
    past: past(accounts, flows, today, 90, tz),
    ahead: total !== null && total > 0 && b ? ahead(total, b, incomes, today, 45, tz) : null,
    lasts: total !== null && total > 0 && b && b.daily > 0 ? Math.floor(total / b.daily) : null,
    months: m, incomes: [...incomes].sort((x, y) => y.date.localeCompare(x.date)).slice(0, 40),
  };
}

/** Rupees typed the way people type them: 42,000 or 42k or 1.2 lakh. */
export function readRupees(raw: unknown): number | null {
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  const m = /^\s*(?:₹|rs\.?|inr)?\s*(-?[\d,]*\.?\d+)\s*(k|thousand|l|lac|lakh|lakhs|cr|crore|crores)?\s*(?:rupees|rs\.?|inr)?\s*$/i.exec(String(raw ?? ""));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, "")), by = !m[2] ? 1 : /^(k|th)/i.test(m[2]) ? 1e3 : /^l/i.test(m[2]) ? 1e5 : 1e7;
  return Number.isFinite(n) ? Math.round(n * by * 100) / 100 : null;
}
