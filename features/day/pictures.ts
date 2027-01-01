import type { Breadth } from "@/core/crowler";
import { inWords } from "@/core/home/say";
import type { AreaId, Slot } from "@/core/life";
import { sameAs, sign, type Picture, type Shape } from "@/features/glyphs/shapes";
import type { Sign } from "@/features/glyphs/signs";

/** `now` is for what is going on this minute: it stays up while it lasts. */
export interface Said extends Picture { say: string; now?: true }
/** What Home knows when it chooses. Anything not known yet is left out, and nothing is made of it. */
export interface Known {
  /** "Thursday 31 December" and "16:09". */
  date: string; hm: string;
  slots: Slot[] | null; late: number; failed?: boolean;
  sky?: { temp: number; code: number; label: string; hourly?: { code: number[] } } | null;
  floor?: Breadth | null;
  /** Sets written down today. */
  sets?: number;
  /** The focus timer, while it runs. */
  focus?: { left: number; on: string } | null;
  /** The workout under way, by name. */
  workout?: string | null;
}

const sg = (name: Sign) => sign(name);
/** What moves the body. True of a class as well, when that is what the class is. */
const BODY: [Picture, RegExp][] = [
  [sg("flower"), /\b(yoga|meditat\w*|stretch(?:es|ing)?|pilates)\b/i],
  [sg("waves"), /\b(swim(?:ming)?|pool)\b/i],
  [sg("bike"), /\b(cycle|cycling|bike|biking)\b/i],
  [sg("mountain"), /\b(hike|hiking|trek(?:king)?|climb(?:ing)?)\b/i],
  [sg("trophy"), /\b(football|badminton|cricket|tennis|basketball|volleyball|tournament|match)\b/i],
  [{ id: "dumbbell" }, /\b(gym|work(?:ing)? ?out|training|lift|lifting|weights|(?:leg|push|pull|chest|back|arm) day)\b/i],
  [{ id: "horse" }, /\b(run(?!-)|running|jog|jogging|sprints?|walk)\b/i],
];
const KINDS: [Picture, RegExp][] = [
  ...BODY,
  [sg("cake"), /\b(birthday|b'?day|anniversary)\b/i],
  [sg("doctor"), /\b(doctor|dentist|clinic|check-?up|physio|hospital|blood test)\b/i],
  [sg("phone"), /\b(call|phone|ring)\b/i],
  [sg("video"), /\b(zoom|google meet|webinar|stand-?up|video call)\b/i],
  [sg("plane"), /\b(flight|fly|airport|plane)\b/i],
  [sg("train"), /\b(train|metro|railway)\b/i],
  [sg("bus"), /\bbus\b/i],
  [sg("car"), /\b(drive|driving|cab|taxi|uber|road trip)\b/i],
  [{ id: "cup" }, /\b(coffee|chai|tea|cafe)\b/i],
  [sg("food"), /\b(breakfast|brunch|lunch|dinner|snack|meal|cook|cooking)\b/i],
  [sg("film"), /\b(movie|film|cinema|netflix)\b/i],
  [sg("music"), /\b(concert|gig|guitar|piano|singing|band|choir|music)\b/i],
  [sg("game"), /\b(gaming|game night|video games?|playstation|xbox)\b/i],
  [sg("party"), /\b(party|fest|celebration|diwali|holi|new year)\b/i],
  [sg("heart"), /\b(date night|wedding|engagement)\b/i],
  [sg("scissors"), /\b(hair ?cut|barber|salon)\b/i],
  [sg("cart"), /\b(shop|shopping|groceries|grocery)\b/i],
  [sg("shirt"), /\b(laundry|ironing)\b/i],
  [sg("brush"), /\b(clean|cleaning|tidy)\b/i],
  [sg("wrench"), /\b(repair|fix|plumber|electrician|carpenter|servicing)\b/i],
  [sg("parcel"), /\b(delivery|parcel|courier|package)\b/i],
  [sg("camera"), /\b(photos?|photo ?shoot|shoot)\b/i],
  [sg("moon"), /\b(sleep|nap|bed ?time)\b/i],
  [{ id: "market" }, /\b(stocks?|market|invest|sip|portfolio|nifty)\b/i],
  [sg("money"), /\b(rent|bill|bank|emi|tax|invoice|pay|fees?)\b/i],
  [sg("code"), /\b(code|coding|leetcode|hackathon|programming|deploy)\b/i],
  [sg("mail"), /\b(e-?mails?|inbox)\b/i],
  [sg("talk"), /\b(presentation|pitch|demo|talk)\b/i],
  [sg("people"), /\b(meeting|meet|sync|interview|1:1|one on one|catch up|hang ?out)\b/i],
];
const TESTED = /\b(exam|test|quiz|viva|mid-?terms?|finals?)\b/i;
const LEARN = /\b(exams?|tests?|quiz|viva|mid-?terms?|finals?|study|studying|class|lectures?|lab|practical|tutorial|tut|seminar|lesson|course|review|read|reading|revise|revision|notes|assignment|homework|submission|project|session|period|prep)\b/i;
const GENERIC = new RegExp(`${LEARN.source}\\s*\\d*`, "gi"), SMALL = /^(and|of|the|to|in|for|on|a|an|with|&|intro|introduction|sec|section|room|hall)$/i;

/**
 * What a class is known as, in as few letters as people use for it.
 * "GTA lecture 4" and "Graph Theory and Applications" are both GTA.
 */
export function nameFor(text: string): string {
  // The subject comes before the room, the teacher and the number of the week.
  for (const part of text.replace(/[([].*?[)\]]/g, " ").split(/\s[-–—|@]\s|[:,|]/)) {
    const words = part.replace(GENERIC, " ").replace(/\b(?:with|by|at)\b.*$/i, " ").replace(/[^\p{L}\p{M}\d+#&'./ -]/gu, " ").split(/\s+/).map((w) => w.replace(/^[-./']+|[-./']+$/g, "")).filter(Boolean);
    while (words.length && SMALL.test(words[0])) words.shift();
    while (words.length && SMALL.test(words[words.length - 1])) words.pop();
    if (!words.length || words.every((w) => /^\d+$/.test(w))) continue;
    const short = words.length > 1 && part !== part.toUpperCase() ? words.find((w) => /^[A-Z]{2,6}$/.test(w) && !/^[IVX]+$/.test(w)) : null;
    if (short) return short;
    const whole = words.join(" ");
    if (whole.length <= 12) return whole;
    const main = words.filter((w) => !SMALL.test(w) && /^\p{L}/u.test(w));
    return main.length > 1 ? main.slice(0, 5).map((w) => w[0].toUpperCase()).join("") : (main[0] ?? whole).slice(0, 16);
  }
  return "";
}

/** What a thing on the list looks like. A class is its name, and nothing is said of what looks like nothing. */
export function looksLike(text: string, area?: AreaId): Picture | null {
  const of = (list: [Picture, RegExp][]) => list.find(([, re]) => re.test(text))?.[0] ?? null;
  if (area === "learning" || LEARN.test(text)) {
    const kind = of(area === "learning" ? BODY : KINDS);
    if (kind) return kind;
    const name = nameFor(text);
    return name ? { id: "word", text: name } : sg(TESTED.test(text) ? "pencil" : "book");
  }
  const kind = of(KINDS); if (kind) return kind;
  // Anything else is only its own name when that is short enough to be read as one.
  const name = nameFor(text), plain = text.trim().replace(/[.\s]+$/, "");
  return name && (plain.length <= 12 || /^[A-Z]{2,6}$/.test(name) && plain.includes(name)) ? { id: "word", text: name } : null;
}

const minutes = (hm: string) => Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5));
/** A task with a time has no end, so it counts as going on for this long. */
const HALF = 30;
const span = (min: number) => [Math.floor(min / 60) ? `${Math.floor(min / 60)} h` : "", min % 60 ? `${min % 60} min` : ""].filter(Boolean).join(" ");
export const away = (min: number) => (min < 1 ? "now" : `in ${span(min)}`);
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
  const next = timed.filter((s) => !s.done && minutes(s.at) > now).sort((a, b) => minutes(a.at) - minutes(b.at))[0];
  const out: Said[] = [], add = (p: Said) => { if (p.say && !out.some((o) => sameAs(o, p))) out.push(p); };

  const done = slots.filter((s) => s.done || (!s.task && s.past)).length, late = k.late ? `${inWords(k.late)} task${k.late === 1 ? " is" : "s are"} late.` : "";
  const day = !k.slots ? (k.failed ? "The day could not be read." : "") : !slots.length ? "Nothing in it yet." : `${inWords(slots.length)} thing${slots.length === 1 ? "" : "s"} today${done ? `, ${done === slots.length ? "all" : inWords(done).toLowerCase()} done` : ""}.`;
  const whole: Said = { id: "head", say: [`${k.date}.`, day, late].filter(Boolean).join(" ") };

  // What is going on leads, and only the first of these: a timer says more about now than the diary does.
  if (k.focus) add({ id: "hourglass", now: true, say: `Focus${k.focus.on ? ` on ${clean(k.focus.on)}` : ""}. ${k.focus.left < 1 ? "Under a minute" : `${k.focus.left} min`} left.` });
  if (k.workout !== null && k.workout !== undefined) add({ id: "dumbbell", ...(out.length ? {} : { now: true as const }), say: `${clean(k.workout) || "Workout"} under way${k.sets ? `, ${k.sets} set${k.sets === 1 ? "" : "s"} in` : ""}.` });
  const busy = out.length > 0;
  for (const s of timed) {
    if (s.done) continue;
    const from = minutes(s.at), end = s.to ? minutes(s.to) + (s.to < s.at ? 1440 : 0) : from + HALF;
    if (from > now || end <= now) continue;
    add({ ...(looksLike(s.text, s.area) ?? { id: "word", text: s.at }), ...(busy ? {} : { now: true as const }), say: s.to ? `${clean(s.text)} until ${s.to}, ${span(end - now)} left.` : `${clean(s.text)}, from ${s.at}.` });
  }

  // Then what is coming. The next one goes before the day when it is close.
  const coming = timed.filter((s) => !s.done && minutes(s.at) > now).sort((a, b) => minutes(a.at) - minutes(b.at)).slice(0, 5)
    .map((s): Said => ({ ...(looksLike(s.text, s.area) ?? { id: "word", text: s.at }), say: `${clean(s.text)} at ${s.at}, ${away(minutes(s.at) - now)}.` }));
  if (next && minutes(next.at) - now <= 180) add(coming[0]);
  add(whole); coming.forEach(add);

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
const KNOWN = ["head", "horse", "mark", "dumbbell", "market", "cup", "eye", "rain", "hourglass", "time", "photo", "word"];
export function tasteFrom(raw: string | null): Taste {
  let v: Partial<Taste> | null = null;
  try { v = JSON.parse(raw ?? "null"); } catch { /* start again */ }
  if (!v || typeof v !== "object") return TASTE;
  const word = typeof v.word === "string" ? v.word.slice(0, 12) : "", cell = Number(v.cell);
  const pick = typeof v.pick === "string" && (KNOWN.includes(v.pick) || /^asked:[\w-]{1,24}$/.test(v.pick)) && (v.pick !== "word" || word.trim()) ? v.pick : null;
  return { pick, word, cell: cell >= CELLS.min && cell <= CELLS.max ? cell : CELLS.usual, hold: v.hold === true };
}
