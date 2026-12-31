import { isLift, readSet, sayKg } from "@/core/health/lift";
import { onlyFood, readFood, sayFood, total } from "@/core/fitness/food";
import { findHabit } from "@/core/habits";
import { readCommand, type Measure } from "@/lib/command";
import { rupees } from "@/lib/money";
import { readWhen } from "@/lib/when";
import { readDay, type Planned } from "./plan";

/**
 * One box, whatever is typed in it.
 *
 * "bench 80 x 5, spent 240 on lunch, slept 7h, gym at 8" is a set, an expense,
 * a night and a task. Anything that isn't clearly one of the others is a task,
 * because that is what a plain sentence in a planner is.
 */
export type Act =
  | ({ kind: "task" } & Planned)
  | { kind: "spend"; amount: number; merchant: string; category?: string }
  | { kind: "came"; amount: number; from: string; source: string }
  | { kind: "holds"; amount: number; name: string }
  | { kind: "measure"; what: Measure; value: number }
  | { kind: "set"; lift: string; kg: number; reps: number; sets: number }
  | { kind: "ate"; text: string }
  | { kind: "habit"; id: string; name: string }
  | { kind: "touch"; id: string; name: string }
  | { kind: "focus"; minutes: number; on: string }
  | { kind: "note" | "journal"; text: string };

/** What it was read from, so a thing that did not save can be left in the box. */
export type Logged = Act & { from: string };

export interface Named { id: string; name: string }
export interface Known { habits: Named[]; people: Named[]; lifts: string[]; last?: string }

/** Two weights and an x between them, a unit, or the word. "Gym at 8" has none of these. */
const SET = /\d\s*[x×*]\s*\d|\d\s*(?:kgs?|kilos?|lbs?)\b|\breps?\b/i;
const WHOLE = /^(?:note|jot|journal|diary|dear diary)[:,\s]/i;

function one(text: string, tz: string, now: Date, k: Known): Act | null {
  if (SET.test(text)) {
    const s = readSet(text, k.lifts, k.last);
    if (s && (isLift(s.lift, k.lifts) || s.lift === k.last)) return { kind: "set", ...s };
  }
  const c = readCommand(text, tz, now);
  if (!c) return null;
  if (c.kind === "habit") { const h = findHabit(k.habits, c.name); return h ? { kind: "habit", id: h.id, name: h.name } : null; }
  if (c.kind === "touch") { const p = findHabit(k.people, c.name); return p ? { kind: "touch", id: p.id, name: p.name } : null; }
  if (c.kind === "task") return { kind: "task", title: c.title, at: c.at ? new Date(c.at) : null, timed: !!c.at, guessed: false };
  if (c.kind === "remind") return { kind: "task", title: c.text, at: new Date(c.at), timed: true, guessed: false };
  if (c.kind === "spend" || c.kind === "came" || c.kind === "holds" || c.kind === "measure" || c.kind === "ate" || c.kind === "focus" || c.kind === "note" || c.kind === "journal") return c;
  return null;
}

/** "and" starts something new when what follows it stands by itself: "called Sam and Riya" is one call. */
function split(part: string, tz: string, now: Date, k: Known): string[] {
  const out: string[] = [];
  let cur = "";
  for (const bit of part.split(/\s+and\s+/i)) {
    if (!cur) { cur = bit; continue; }
    const reads = one(cur, tz, now, k), joined = `${cur} and ${bit}`;
    if (one(bit, tz, now, k) || (reads && (readWhen(bit, tz, now).timed || !one(joined, tz, now, k)))) { out.push(cur); cur = bit; } else cur = joined;
  }
  return cur ? [...out, cur] : out;
}

export function readLog(text: string, tz: string, known: Partial<Known> = {}, now = new Date()): Logged[] {
  const k: Known = { habits: [], people: [], lifts: [], ...known };
  const out: Logged[] = [];
  for (const line of text.split(/[;\n]+/).map((s) => s.trim()).filter(Boolean)) {
    // A note keeps its commas, and so does ₹1,200.
    const parts = WHOLE.test(line) ? [line] : line.split(/,(?!\d{2,3}\b)|(?<!\d),/).flatMap((p) => split(p.trim(), tz, now, k));
    for (const p of parts.map((s) => s.trim()).filter(Boolean)) {
      const a = one(p, tz, now, k);
      if (a?.kind === "set") k.last = a.lift;
      // "ate 2 roti, dal and curd" is one meal. What follows is part of it for as long as it is only food.
      const meal = out[out.length - 1];
      if (meal?.kind === "ate" && (!a || a.kind === "ate") && onlyFood(p.replace(/^(?:i\s+)?(?:ate|had|eaten)\s+/i, ""))) { meal.text += `, ${p}`; meal.from += `, ${p}`; continue; }
      if (a) { out.push({ ...a, from: p }); continue; }
      const day = readDay(p, tz, now);
      out.push(...day.map((t): Logged => ({ kind: "task", ...t, from: day.length === 1 ? p : t.title })));
    }
  }
  return out.slice(0, 14);
}

const hours = (h: number) => { const m = Math.round(h * 60); return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
export const sayMeasure = (what: Measure, v: number): [string, string] =>
  what === "waterMl" ? [v >= 1000 ? `${v / 1000} l` : `${v} ml`, "water"] : what === "sleepHours" ? [hours(v), "sleep"] : what === "weightKg" ? [`${v} kg`, "weight"] : [v.toLocaleString("en-IN"), "steps"];

/** What it is, then where it goes. A task says its time instead, which is the page's to format. */
export function sayAct(a: Exclude<Act, { kind: "task" }>): [string, string] {
  switch (a.kind) {
    case "spend": return [rupees(a.amount), a.merchant === "Cash" ? "spent" : `spent, ${a.merchant.toLowerCase()}`];
    case "came": return [rupees(a.amount), a.from ? `in, ${a.from.toLowerCase()}` : "came in"];
    case "holds": return [rupees(a.amount), `is what’s in ${a.name || "the bank"}`];
    case "measure": return sayMeasure(a.what, a.value);
    case "set": return [a.lift, `${sayKg(a.kg)} for ${a.reps}${a.sets > 1 ? `, ${a.sets} sets` : ""}`];
    case "ate": { const f = readFood(a.text), t = total(f.got); return [f.got.map(sayFood).concat(f.unknown).join(", "), `${t.kcal} kcal, ${Math.round(t.protein)} g protein`]; }
    case "habit": return [a.name, "done today"];
    case "touch": return [a.name, "spoke today"];
    case "focus": return [`${a.minutes} minutes`, a.on ? `on ${a.on}` : "of focus"];
    case "note": return ["Note", a.text];
    case "journal": return ["Journal", a.text];
  }
}
