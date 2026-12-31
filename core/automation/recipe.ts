/**
 * When this happens, do that.
 *
 * What an automation is, what it may hold, and how to say it in a sentence.
 * Shared by the page, the runner and the chat, so nothing here reads or sends.
 */
export const DAILY_WHEN = ["task_overdue", "aqi_above", "crypto_move", "low_steps", "unread_email"] as const;
export type Condition = (typeof DAILY_WHEN)[number];
export const EVENTS = ["task_done", "spent", "income", "habit", "reminder"] as const;
export type EventKind = (typeof EVENTS)[number];

export type Trigger =
  | { type: "daily"; /** UTC. */ time: string; /** Sunday is 0, where they live. Left out means every day. */ days?: number[]; since?: string }
  | { type: "condition"; when: Condition; threshold?: number }
  | { type: "event"; on: EventKind; over?: number; match?: string; /** Nothing from before this counts. */ since?: string }
  | { type: "hook"; /** Goes up when the address is replaced, which kills the old one. */ n: number };

export const DOES = ["do", "write", "send", "tell", "task", "note"] as const;
export type Doing = (typeof DOES)[number];
/** `to` is the connection a send goes through. */
export interface Step { do: Doing; text: string; to?: string }
export interface Workflow { directive?: string; steps?: Step[] }
export interface Recipe { name: string; trigger: Trigger; steps: Step[] }

export const TRIGGERS: Record<Condition | EventKind | "daily" | "hook", { ask: string; group: string; unit?: string; start?: number; /** What a step can put in curly brackets. */ gives: string[] }> = {
  daily: { ask: "At a time", group: "Clock", gives: [] },
  task_done: { ask: "I finish a task", group: "In SAGE", gives: ["title"] },
  spent: { ask: "I spend money", group: "In SAGE", unit: "rupees or more", start: 0, gives: ["amount", "merchant", "category"] },
  income: { ask: "Money comes in", group: "In SAGE", unit: "rupees or more", start: 0, gives: ["amount", "from"] },
  habit: { ask: "I tick a habit", group: "In SAGE", gives: ["habit"] },
  reminder: { ask: "A reminder goes off", group: "In SAGE", gives: ["text"] },
  task_overdue: { ask: "A task goes overdue", group: "In SAGE", gives: [] },
  unread_email: { ask: "There is unread email", group: "In SAGE", gives: [] },
  low_steps: { ask: "My steps are low", group: "In SAGE", unit: "steps or fewer", start: 3000, gives: [] },
  aqi_above: { ask: "The air gets bad", group: "Outside", unit: "AQI or more", start: 150, gives: [] },
  crypto_move: { ask: "A coin moves a lot", group: "Outside", unit: "% or more", start: 5, gives: [] },
  hook: { ask: "Another app calls SAGE", group: "Outside", gives: ["title", "text"] },
};
export type TriggerKey = keyof typeof TRIGGERS;
export const keyOf = (t: Trigger): TriggerKey => (t.type === "condition" ? t.when : t.type === "event" ? t.on : t.type);

export const STEPS: Record<Doing, { ask: string; hint: string; max: number }> = {
  do: { ask: "SAGE does it", hint: "Read my tasks, spending and habits for today and write five short lines about how it went.", max: 2000 },
  write: { ask: "SAGE writes something", hint: "One line, warm and dry, about finishing {title}.", max: 1000 },
  send: { ask: "Send to an app", hint: "{answer}", max: 1500 },
  tell: { ask: "Notify me", hint: "{what}", max: 400 },
  task: { ask: "Add a task", hint: "{title}", max: 300 },
  note: { ask: "Save a note", hint: "{answer}", max: 1500 },
};

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
const MAX_STEPS = 6;
const str = (v: unknown, n: number) => (typeof v === "string" ? v.trim().slice(0, n) : "");
const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return Number.isFinite(n) && v !== null && v !== "" ? Math.min(hi, Math.max(lo, n)) : undefined; };

const sinceOf = (v: unknown) => (typeof v === "string" && Number.isFinite(Date.parse(v)) ? { since: v } : {});
export function tidyTrigger(v: unknown): Trigger | null {
  const t = (v ?? {}) as Record<string, unknown>;
  if (t.type === "daily") {
    if (!HM.test(String(t.time))) return null;
    const days = Array.isArray(t.days) ? [...new Set(t.days.map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d < 7))].sort() : [];
    return { type: "daily", time: String(t.time), ...(days.length && days.length < 7 ? { days } : {}), ...sinceOf(t.since) };
  }
  if (t.type === "condition" && DAILY_WHEN.includes(t.when as Condition)) {
    const when = t.when as Condition, at = TRIGGERS[when].unit ? num(t.threshold, 0, 1e6) ?? TRIGGERS[when].start : undefined;
    return { type: "condition", when, ...(at !== undefined ? { threshold: at } : {}) };
  }
  if (t.type === "event" && EVENTS.includes(t.on as EventKind)) {
    const on = t.on as EventKind, over = TRIGGERS[on].unit ? num(t.over, 0, 1e9) : undefined, match = str(t.match, 60);
    return { type: "event", on, ...(over ? { over } : {}), ...(match ? { match } : {}), ...sinceOf(t.since) };
  }
  if (t.type === "hook") return { type: "hook", n: Math.max(1, Math.floor(num(t.n, 1, 1e6) ?? 1)) };
  return null;
}

/** What a recipe holds once it has been checked, or the one thing to put right. */
export function tidyRecipe(v: unknown): { ok: true; recipe: Recipe } | { ok: false; error: string } {
  const r = (v ?? {}) as Record<string, unknown>, trigger = tidyTrigger(r.trigger);
  if (!trigger) return { ok: false, error: "Say when it should run." };
  const given = Array.isArray(r.steps) ? r.steps.slice(0, MAX_STEPS) : [];
  const steps: Step[] = [];
  for (const g of given as Record<string, unknown>[]) {
    if (!DOES.includes(g?.do as Doing)) return { ok: false, error: "One of the steps isn't something SAGE knows how to do." };
    const what = g.do as Doing, text = str(g.text, STEPS[what].max), to = str(g.to, 60);
    if (!text) return { ok: false, error: `Step ${steps.length + 1} is empty.` };
    if (what === "send" && !to) return { ok: false, error: `Choose which app step ${steps.length + 1} sends to.` };
    // Whoever holds the address chooses the words that arrive with it. They may
    // be quoted and summed up. They may not be acted on with SAGE's own hands.
    if (what === "do" && trigger.type === "hook") return { ok: false, error: "When another app starts it, SAGE can write, send, notify and save, but not act on its own. Use “SAGE writes something”." };
    steps.push({ do: what, text, ...(what === "send" ? { to } : {}) });
  }
  if (!steps.length) return { ok: false, error: "Give it something to do." };
  return { ok: true, recipe: { name: str(r.name, 80) || nameFor(trigger, steps), trigger, steps } };
}

/** Automations written before there were steps had one instruction, which is one step. */
export const stepsOf = (w: Workflow | null | undefined): Step[] => (w?.steps?.length ? w.steps : w?.directive ? [{ do: "do", text: w.directive }] : []);

/* ── said in words ──────────────────────────────────────────────────────── */

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const list = (a: string[]) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;
/** `local` turns the stored time into the time where they live. */
export function sayTrigger(t: Trigger, local: (utc: string) => string = (x) => x): string {
  if (t.type === "daily") {
    const d = t.days?.join(), at = local(t.time);
    return d === "1,2,3,4,5" ? `Weekdays at ${at}` : d === "0,6" ? `Weekends at ${at}` : t.days?.length ? `${list(t.days.map((x) => DAY[x]))} at ${at}` : `Every day at ${at}`;
  }
  if (t.type === "hook") return "When another app calls";
  if (t.type === "condition") switch (t.when) {
    case "task_overdue": return "When a task goes overdue";
    case "unread_email": return "When there is unread email";
    case "low_steps": return `When my steps are under ${(t.threshold ?? 3000).toLocaleString("en-IN")}`;
    case "aqi_above": return `When the AQI passes ${t.threshold ?? 150}`;
    case "crypto_move": return `When a coin moves over ${t.threshold ?? 5}%`;
  }
  const about = t.match ? ` with “${t.match}”` : "";
  switch (t.on) {
    case "task_done": return `When I finish a task${about}`;
    case "spent": return `When I spend${t.over ? ` ${rupees(t.over)} or more` : ""}${t.match ? ` on “${t.match}”` : ""}`;
    case "income": return `When ${t.over ? `${rupees(t.over)} or more` : "money"} comes in${about}`;
    case "habit": return t.match ? `When I tick “${t.match}”` : "When I tick a habit";
    case "reminder": return `When a reminder goes off${about}`;
  }
}
export function sayStep(s: Step, app: (id: string) => string | undefined = () => undefined): string {
  switch (s.do) {
    case "do": return "SAGE does it";
    case "write": return "SAGE writes";
    case "send": return app(s.to ?? "") ?? "An app that isn't connected";
    case "tell": return "Notify me";
    case "task": return "Add a task";
    case "note": return "Save a note";
  }
}
function nameFor(t: Trigger, steps: Step[]): string {
  const last = sayStep(steps.at(-1)!, () => "Send it on");
  return `${TRIGGERS[keyOf(t)].ask}: ${last[0].toLowerCase()}${last.slice(1)}`.slice(0, 80);
}

/* ── what happened, and what to say about it ────────────────────────────── */

export interface Happening { /** One and the same for one thing that happened, however often it is noticed. */ id: string; /** In a sentence. */ what: string; fields: Record<string, string> }

/** A payload as one flat list: {"a":{"b":1}} is a.b. Sized so that a huge one can't fill anything. */
export function flatten(v: unknown, max = 40): Record<string, string> {
  const out: Record<string, string> = {};
  const go = (x: unknown, at: string, deep: number) => {
    if (Object.keys(out).length >= max || deep > 5 || x === null || x === undefined) return;
    if (typeof x === "object") { for (const [k, y] of Object.entries(x).slice(0, 60)) if (/^[\w-]{1,60}$/.test(k)) go(y, at ? `${at}.${k}` : k, deep + 1); }
    else if (at) out[at] = String(x).slice(0, 1000);
    else out.text = String(x).slice(0, 4000);
  };
  go(v, "", 0);
  return out;
}
/** What a call from outside was about: the first thing in it that reads like a subject. */
export function gist(f: Record<string, string>): string {
  const keys = Object.keys(f);
  for (const want of ["title", "subject", "text", "message", "content", "name", "value1", "summary", "description"]) {
    const k = keys.filter((x) => x === want || x.endsWith(`.${want}`)).sort((a, b) => a.split(".").length - b.split(".").length)[0];
    if (k && f[k].trim()) return f[k].trim().slice(0, 300);
  }
  return keys.length ? keys.slice(0, 3).map((k) => `${k} ${f[k]}`).join(", ").slice(0, 300) : "Something called";
}

/** Puts what happened into a step's words. A name nobody gave a value to leaves nothing behind. */
export function fill(text: string, h: Happening, extra: Record<string, string> = {}): string {
  const all: Record<string, string> = { ...h.fields, what: h.what, all: Object.entries(h.fields).map(([k, v]) => `${k}: ${v}`).join("\n"), ...extra };
  // From outside, "title" is often one floor down.
  const find = (k: string) => (Object.hasOwn(all, k) ? all[k] : all[Object.keys(all).find((x) => x.endsWith(`.${k}`)) ?? ""] ?? (k === "title" || k === "text" ? h.what : ""));
  return text.replace(/\{([\w-]+(?:\.[\w-]+)*)\}/g, (_, k: string) => find(k)).trim();
}

export interface Row { id: string; type: string; createdAt: string; payload: Record<string, unknown> }
export const EVENT_TYPE: Record<EventKind, string> = { task_done: "task.done", spent: "finance.expense", income: "money.in", habit: "habit.tick", reminder: "reminder.fired" };
/** A stored event as something that happened, if it is what this trigger is waiting for. */
export function matches(t: Extract<Trigger, { type: "event" }>, r: Row): Happening | null {
  if (EVENT_TYPE[t.on] !== r.type || (t.since && Date.parse(r.createdAt) < Date.parse(t.since))) return null;
  const p = r.payload ?? {}, s = (k: string) => (p[k] === undefined || p[k] === null ? "" : String(p[k])), amount = Number(p.amount) || 0;
  const h: Omit<Happening, "id"> =
    t.on === "task_done" ? { what: `Finished ${s("title")}`, fields: { title: s("title") } }
    : t.on === "spent" ? { what: `Spent ${rupees(amount)}${s("merchant") && s("merchant") !== "—" ? ` at ${s("merchant")}` : ""}`, fields: { amount: String(amount), merchant: s("merchant"), category: s("category") } }
    : t.on === "income" ? { what: `${rupees(amount)} came in${s("from") ? ` from ${s("from")}` : ""}`, fields: { amount: String(amount), from: s("from") } }
    : t.on === "habit" ? { what: `Did ${s("habit") || "a habit"}`, fields: { habit: s("habit") } }
    : { what: s("text"), fields: { text: s("text") } };
  // A receipt found in last month's mail is written down today, and is not news.
  if (typeof p.date === "string" && Date.parse(r.createdAt) - Date.parse(p.date) > 3 * 864e5) return null;
  if (t.over && amount < t.over) return null;
  if (t.match && !Object.values(h.fields).some((v) => v.toLowerCase().includes(t.match!.toLowerCase()))) return null;
  return { id: r.id, ...h };
}

/** Something to try it with before the real thing has happened. */
export function sample(t: Trigger): Happening {
  const f: Record<string, string> = t.type === "event" ? { task_done: { title: "Lab record" }, spent: { amount: String(Math.max(t.over ?? 0, 240)), merchant: "Third Wave Coffee", category: "food" }, income: { amount: String(Math.max(t.over ?? 0, 5000)), from: "Stipend" }, habit: { habit: "Read" }, reminder: { text: "Call home" } }[t.on] as Record<string, string> : t.type === "hook" ? { title: "A test from SAGE", text: "This is what a call looks like." } : {};
  return { id: "", what: t.type === "daily" || t.type === "condition" ? sayTrigger(t) : t.type === "hook" ? "A test from SAGE" : matches({ ...t, since: undefined, match: undefined }, { id: "", type: EVENT_TYPE[t.on], createdAt: "", payload: f })!.what, fields: f };
}

/** Counting from now: switching one on, or changing when it runs, says nothing about what already happened. */
export const fromNow = (t: Trigger, now = new Date()): Trigger => (t.type === "daily" || t.type === "event" ? { ...t, since: now.toISOString() } : t);

/** Is a daily one due? `since` is the last run, or when it was made: one written at nine at night has not missed this morning. */
export function dueNow(t: Extract<Trigger, { type: "daily" }>, since: string, now: Date, tz: string): boolean {
  const [h, m] = t.time.split(":").map(Number), at = new Date(now);
  at.setUTCHours(h, m, 0, 0);
  if (now < at || new Date(since) >= at) return false;
  return !t.days?.length || t.days.includes(DAY.indexOf(new Intl.DateTimeFormat("en-GB", { weekday: "long", timeZone: tz }).format(at)));
}

/** Written already. `app` is what it needs before it can be switched on. */
export interface Idea { name: string; why: string; at?: string; trigger: Trigger; steps: (Omit<Step, "to"> & { app?: true })[] }
export const IDEAS: Idea[] = [
  { name: "Morning brief", why: "Your day in five lines, waiting when you wake up.", at: "07:30", trigger: { type: "daily", time: "00:00" }, steps: [{ do: "do", text: "Read my calendar, open tasks, reminders and unread email. Write my day in five short lines, the most important first." }, { do: "send", text: "{answer}", app: true }] },
  { name: "Day in review", why: "What got done, spent and skipped, sent at night.", at: "21:30", trigger: { type: "daily", time: "00:00" }, steps: [{ do: "do", text: "Read today's finished tasks, spending and habits. Write how the day went in four short lines, then one thing to do first tomorrow." }, { do: "send", text: "{answer}", app: true }] },
  { name: "Big spend alert", why: "Hear about it the moment it is logged.", trigger: { type: "event", on: "spent", over: 2000 }, steps: [{ do: "tell", text: "{what}. Is that in the budget?" }] },
  { name: "Share finished work", why: "Finished tasks show up in your group's channel.", trigger: { type: "event", on: "task_done" }, steps: [{ do: "send", text: "Done: {title}", app: true }] },
  { name: "Anything to a task", why: "Forms, starred mail, a phone shortcut: whatever calls becomes a task.", trigger: { type: "hook", n: 1 }, steps: [{ do: "task", text: "{title}" }] },
  { name: "Sum it up for me", why: "Send any text in and get two lines on your phone.", trigger: { type: "hook", n: 1 }, steps: [{ do: "write", text: "Sum this up in two short lines." }, { do: "tell", text: "{answer}" }] },
  { name: "Sunday reset", why: "Clears the week and lines up the next one.", at: "18:00", trigger: { type: "daily", time: "00:00", days: [0] }, steps: [{ do: "do", text: "Look at my overdue and open tasks. Write a short plan for the coming week: three things that matter, and what to drop." }, { do: "note", text: "Plan for the week\n{answer}" }] },
  { name: "Payday", why: "Decide where it goes before it goes.", trigger: { type: "event", on: "income", over: 1000 }, steps: [{ do: "task", text: "Split {amount} rupees from {from} between savings and spending" }] },
];
