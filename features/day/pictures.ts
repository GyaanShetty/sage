import type { Breadth } from "@/core/crowler";
import { inWords } from "@/core/home/say";
import type { Slot } from "@/core/life";
import type { Picture, Shape } from "@/features/glyphs/shapes";

export interface Said extends Picture { say: string }
/** What Home knows when it chooses. Anything not known yet is left out, and nothing is made of it. */
export interface Known {
  /** "Thursday 31 December" and "16:09". */
  date: string; hm: string;
  slots: Slot[] | null; late: number; failed?: boolean;
  sky?: { temp: number; code: number; label: string; hourly?: { code: number[] } } | null;
  floor?: Breadth | null;
  /** Sets written down today. */
  sets?: number;
}

const KINDS: [Shape, RegExp][] = [
  ["horse", /\b(run|running|jog|jogging|sprints?|walk|hike|cycle|cycling|ride|swim|football|badminton|cricket)\b/i],
  ["dumbbell", /\b(gym|work ?out|training|lift|lifting|weights|(?:leg|push|pull|chest|back|arm) day)\b/i],
  ["cup", /\b(breakfast|brunch|lunch|dinner|coffee|chai|tea|snack)\b/i],
  ["market", /\b(stocks?|market|invest|sip|portfolio|nifty)\b/i],
  ["eye", /\b(exam|test|quiz|viva|study|class|lecture|lab|seminar|review|read|reading|revise|revision|notes|assignment|project|interview)\b/i],
];
/** What a thing on the list looks like, when it looks like anything. */
export const looksLike = (text: string): Shape | null => KINDS.find(([, re]) => re.test(text))?.[0] ?? null;

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
export function away(min: number): string {
  if (min < 1) return "now";
  const h = Math.floor(min / 60), m = min % 60;
  return `in ${[h ? `${h} h` : "", m ? `${m} min` : ""].filter(Boolean).join(" ")}`;
}
const wet = (c: number) => (c >= 51 && c <= 67) || (c >= 80 && c <= 82) || c >= 95;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const said = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const clean = (t: string) => t.trim().replace(/[.\s]+$/, "");

/**
 * What the top of Home should be a picture of, best first.
 *
 * Each one is there because of something true today and says what. The next
 * thing leads when it is close; before that it is the day as a whole.
 */
export function pictures(k: Known): Said[] {
  const now = minutes(k.hm), slots = k.slots ?? [], timed = slots.filter((s) => s.at !== "any time");
  const next = timed.filter((s) => !s.done && minutes(s.at) >= now).sort((a, b) => minutes(a.at) - minutes(b.at))[0];
  const out: Said[] = [], add = (p: Said) => { if (p.say && !out.some((o) => o.id === p.id)) out.push(p); };

  const done = slots.filter((s) => s.done || (!s.task && s.past)).length, late = k.late ? `${inWords(k.late)} task${k.late === 1 ? " is" : "s are"} late.` : "";
  const day = !k.slots ? (k.failed ? "The day could not be read." : "") : !slots.length ? "Nothing in it yet." : `${inWords(slots.length)} thing${slots.length === 1 ? "" : "s"} today${done ? `, ${done === slots.length ? "all" : inWords(done).toLowerCase()} done` : ""}.`;
  const whole: Said = { id: "head", say: [`${k.date}.`, day, late].filter(Boolean).join(" ") };

  const gap = next ? minutes(next.at) - now : Infinity;
  const ahead: Said | null = next ? { ...(looksLike(next.text) ? { id: looksLike(next.text)! } : { id: "time" as const, text: next.at }), say: `${clean(next.text)} at ${next.at}, ${away(gap)}.` } : null;
  if (ahead && gap <= 180) { add(ahead); add(whole); } else { add(whole); if (ahead) add(ahead); }

  if (k.sky) {
    const from = (k.sky.hourly?.code ?? []).findIndex((c, i) => i > 0 && wet(c));
    if (wet(k.sky.code)) add({ id: "rain", say: `${k.sky.label} now, ${k.sky.temp}°.` });
    else if (from > 0) add({ id: "rain", say: `Rain from about ${String((Math.floor(now / 60) + from) % 24).padStart(2, "0")}:00.` });
  }
  if (k.sets) add({ id: "dumbbell", say: `${inWords(k.sets)} set${k.sets === 1 ? "" : "s"} done today.` });
  if (k.floor?.total) add({ id: "market", say: `${k.floor.up.toLocaleString("en-IN")} of ${k.floor.total.toLocaleString("en-IN")} NSE companies rose${k.floor.date ? ` on ${said(k.floor.date)}` : " at the last close"}.` });
  if (k.slots && !slots.length) add({ id: "mark", say: "Type the day in the box and it lands here." });
  add({ id: "time", text: k.hm, say: `It is ${k.hm}.` });
  return out;
}

/* ── what somebody has asked for instead ─────────────────────────────── */

export const CELLS = { min: 5, max: 13, usual: 6.5 } as const;
/** `pick` is null while the day chooses. */
export type Pick = Shape | "word" | `asked:${string}`;
export interface Taste { pick: Pick | null; word: string; cell: number; hold: boolean }
export const TASTE: Taste = { pick: null, word: "", cell: CELLS.usual, hold: false };
const KNOWN = ["head", "horse", "mark", "dumbbell", "market", "cup", "eye", "rain", "time", "photo", "word"];
export function tasteFrom(raw: string | null): Taste {
  let v: Partial<Taste> | null = null;
  try { v = JSON.parse(raw ?? "null"); } catch { /* start again */ }
  if (!v || typeof v !== "object") return TASTE;
  const word = typeof v.word === "string" ? v.word.slice(0, 12) : "", cell = Number(v.cell);
  const pick = typeof v.pick === "string" && (KNOWN.includes(v.pick) || /^asked:[\w-]{1,24}$/.test(v.pick)) && (v.pick !== "word" || word.trim()) ? v.pick : null;
  return { pick, word, cell: cell >= CELLS.min && cell <= CELLS.max ? cell : CELLS.usual, hold: v.hold === true };
}
