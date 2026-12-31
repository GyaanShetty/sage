import { readWhen } from "@/lib/when";
import { tzDay } from "@/lib/config";
import { readRupees, SOURCES } from "@/core/money";
import { KINDS } from "@/core/assets";
import { SORTS, STAGES } from "@/core/products";

/**
 * Everything that can be written down, and what each needs to be told.
 *
 * One list, read by three things: the box that takes a sentence or a photo and
 * fills a form in from it, the form that is then shown to be checked, and the
 * save. Nothing is ever saved from here without having been looked at.
 */
export type FieldType = "money" | "number" | "date" | "when" | "text" | "long" | "pick" | "yes";
export interface FillField { key: string; label: string; type: FieldType; need?: boolean; options?: readonly (readonly [string, string])[]; hint?: string }
export interface Form { id: string; name: string; about: string; page: string; scope: string; fields: readonly FillField[] }
export type Values = Record<string, string | number | boolean>;
export interface Filled { form: string; values: Values; missing: string[] }

const same = (xs: readonly string[]) => xs.map((x) => [x, x[0].toUpperCase() + x.slice(1)] as const);
const f = (key: string, label: string, type: FieldType, more: Partial<FillField> = {}): FillField => ({ key, label, type, ...more });

export const FORMS: readonly Form[] = [
  { id: "expense", name: "Money spent", about: "a payment, a bill or a receipt", page: "/budget", scope: "expenses", fields: [f("amount", "Rupees", "money", { need: true }), f("merchant", "Where", "text"), f("category", "Category", "text", { hint: "food, transport, bills" }), f("date", "Day", "date"), f("recurring", "Every month", "yes")] },
  { id: "income", name: "Money in", about: "salary, a stipend, a client paying, a gift or a refund", page: "/budget", scope: "money", fields: [f("amount", "Rupees", "money", { need: true }), f("from", "From", "text"), f("kind", "What for", "pick", { options: same(SOURCES) }), f("date", "Day", "date"), f("repeats", "Every month", "yes")] },
  { id: "balance", name: "Balance", about: "how much there is in a bank account or in cash right now", page: "/budget", scope: "money", fields: [f("amount", "In it now", "money", { need: true }), f("name", "Account", "text", { hint: "HDFC, cash" })] },
  { id: "task", name: "Task", about: "something to do", page: "/workspace", scope: "tasks", fields: [f("title", "What", "text", { need: true }), f("dueAt", "By", "when")] },
  { id: "reminder", name: "Reminder", about: "something to be reminded of at a time", page: "/calendar", scope: "tasks", fields: [f("text", "About", "text", { need: true }), f("remindAt", "When", "when", { need: true })] },
  { id: "event", name: "Event", about: "something in the calendar with a start", page: "/calendar", scope: "calendar", fields: [f("summary", "What", "text", { need: true }), f("start", "Starts", "when", { need: true }), f("minutes", "Minutes", "number"), f("location", "Where", "text")] },
  { id: "note", name: "Note", about: "a thought to keep", page: "/workspace?tab=notes", scope: "notes", fields: [f("title", "Title", "text"), f("content", "Note", "long", { need: true })] },
  { id: "body", name: "Body", about: "weight, water, sleep, steps or resting heart rate", page: "/health", scope: "health", fields: [f("weightKg", "Weight, kg", "number"), f("waterMl", "Water today, ml", "number"), f("sleepHours", "Slept, hours", "number"), f("steps", "Steps", "number"), f("restingHr", "Resting heart rate", "number")] },
  { id: "habit", name: "Habit", about: "a new habit to keep, not one just done", page: "/habits", scope: "habits", fields: [f("name", "What", "text", { need: true }), f("perWeek", "Days a week", "number")] },
  { id: "exam", name: "Exam", about: "a paper with a date", page: "/exam", scope: "exams", fields: [f("subject", "Subject", "text", { need: true }), f("at", "When", "when", { need: true }), f("syllabus", "Syllabus", "long")] },
  { id: "application", name: "Application", about: "a job or internship applied for or found", page: "/career", scope: "career", fields: [f("company", "Company", "text", { need: true }), f("role", "Role", "text"), f("stage", "Stage", "pick", { options: same(["applied", "assessment", "interview", "offer", "rejected"]) }), f("deadline", "Deadline", "date"), f("notes", "Notes", "long")] },
  { id: "decision", name: "Decision", about: "a call made, what is expected of it and when to look back", page: "/decisions", scope: "decisions", fields: [f("title", "What was decided", "text", { need: true }), f("reasoning", "Why", "long"), f("expectation", "What you expect", "long", { need: true }), f("confidence", "How sure, 50 to 99", "number"), f("reviewAt", "Look back on", "date", { need: true })] },
  { id: "asset", name: "Asset", about: "something owned or owed: a deposit, a fund, gold, a device, a vehicle, a loan, a card, insurance or a subscription", page: "/assets", scope: "assets", fields: [
    f("kind", "Kind", "pick", { need: true, options: KINDS.map((k) => [k.id, k.label] as const) }), f("name", "Name", "text", { need: true }), f("where", "Bank, insurer or shop", "text"), f("value", "Worth or amount", "money"), f("cost", "Paid", "money"), f("monthly", "Each month, premium or EMI", "money"),
    f("cover", "Cover or limit", "money"), f("rate", "Rate, %", "number"), f("qty", "Units or grams", "number"), f("from", "Started or bought", "date"), f("to", "Ends, renews or matures", "date"), f("code", "Serial, plate or policy number", "text")] },
  { id: "holding", name: "Shares", about: "shares or crypto held", page: "/portfolio", scope: "portfolio", fields: [f("symbol", "Symbol", "text", { need: true, hint: "RELIANCE.NS" }), f("qty", "How many", "number", { need: true }), f("avgCost", "Paid for each", "money", { need: true }), f("kind", "Kind", "pick", { options: [["stock", "Stock"], ["crypto", "Crypto"]] }), f("thesis", "Why you hold it", "long")] },
  { id: "product", name: "Product", about: "something made, run or sold", page: "/products", scope: "products", fields: [f("name", "Name", "text", { need: true }), f("sort", "Sort", "pick", { options: SORTS.map((s) => [s.id, s.label] as const) }), f("stage", "Stage", "pick", { options: same(STAGES) }), f("url", "Address", "text"), f("about", "What it is", "long")] },
  { id: "person", name: "Person", about: "someone to keep up with", page: "/people", scope: "people", fields: [f("name", "Name", "text", { need: true }), f("every", "Every how many days", "number"), f("birthday", "Birthday", "date"), f("tag", "Who they are", "text"), f("note", "Note", "long")] },
  { id: "job", name: "House job", about: "a chore, or something at home that comes round", page: "/house", scope: "house", fields: [f("name", "What", "text", { need: true }), f("every", "Every how many days", "number"), f("due", "Once, on", "date"), f("note", "Note", "long")] },
];
export const formAt = (id: unknown): Form | undefined => FORMS.find((x) => x.id === id);

const DAY = /^\d{4}-\d\d-\d\d$/;
/** A day that exists: the 31st of February is not one. */
const real = (d: string) => DAY.test(d) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d;
const realish = (d: string) => { try { return real(d); } catch { return false; } };

/** One value as the form holds it, or null when it isn't one. */
export function cleanValue(fld: FillField, raw: unknown): string | number | boolean | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || /^(null|none|n\/a|unknown|undefined)$/i.test(s)) return null;
  switch (fld.type) {
    case "money": { const n = readRupees(raw); return n !== null && n >= 0 && n < 1e12 ? n : null; }
    case "number": { const n = Number(s.replace(/[,%\s]/g, "").replace(/[a-z]+$/i, "")); return Number.isFinite(n) && n >= 0 && n < 1e10 ? n : null; }
    case "yes": return /^(true|yes|y|1)$/i.test(s);
    case "date": return realish(s.slice(0, 10)) ? s.slice(0, 10) : null;
    case "when": { if (realish(s)) return s; const t = Date.parse(s); return Number.isFinite(t) && t > 9.4e11 && t < 4.1e12 ? new Date(t).toISOString() : null; }
    case "pick": { const w = s.toLowerCase(); return (fld.options?.find(([v, l]) => v.toLowerCase() === w || l.toLowerCase() === w) ?? [null])[0]; }
    case "text": return s.replace(/\s+/g, " ").slice(0, 160);
    default: return s.slice(0, 4000);
  }
}

export const missingFrom = (form: Form, v: Values): string[] => {
  const out = form.fields.filter((x) => x.need && (v[x.key] === undefined || v[x.key] === "")).map((x) => x.key);
  if (form.id === "body" && !form.fields.some((x) => Number(v[x.key]) > 0)) out.push("weightKg");
  // What an asset can't do without depends on what it is.
  if (form.id === "asset") for (const k of KINDS.find((x) => x.id === v.kind)?.fields ?? []) if (k.need && !out.includes(k.key) && form.fields.some((x) => x.key === k.key) && (v[k.key] === undefined || v[k.key] === "")) out.push(k.key);
  return out;
};

/** What came back from the model, held to the form. Anything the form has no place for is dropped. */
export function fillFrom(id: unknown, pairs: unknown): Filled | null {
  const form = formAt(id);
  if (!form || !Array.isArray(pairs)) return null;
  const values: Values = {};
  for (const p of pairs as { key?: unknown; value?: unknown }[]) {
    const fld = form.fields.find((x) => x.key === p?.key), v = fld && cleanValue(fld, p.value);
    if (fld && v !== null && v !== undefined && v !== false) values[fld.key] = v;
  }
  return Object.keys(values).length ? { form: form.id, values, missing: missingFrom(form, values) } : null;
}

/* ── without a model ────────────────────────────────────────────────────── */

const MONEY = /(?:₹|rs\.?|inr)\s*([\d,]*\.?\d+)\s*(k|lakhs?|lac|l|crores?|cr)?\b|\b([\d,]*\.?\d+)\s*(k|lakhs?|lac|crores?|cr|rupees|rs|bucks)\b/i;
const takeMoney = (t: string): { n: number; rest: string } | null => {
  const m = MONEY.exec(t) ?? /(?:^|\s)([\d,]*\.?\d+)(?=\s|$)/.exec(t);
  if (!m) return null;
  const num = m[1] ?? m[3], by = (m[2] ?? m[4] ?? "").replace(/^(rupees|rs|bucks)$/i, ""), n = readRupees(num + by);
  return n && n > 0 ? { n, rest: t.replace(m[0], " ").replace(/\s+/g, " ").trim() } : null;
};
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const strip = (s: string) => cap(s.replace(/^(?:i\s+)?(?:have\s+)?(?:just\s+)?(?:spent|paid|bought|got|received|earned|made|add(?:ed)?|remind me(?: to| about| that)?|note(?: that| to self)?:?|new|a|an|the|for|on|at|to|from|of)\b\s*/i, "").replace(/^(?:for|on|at|to|from|of|in)\s+/i, "").replace(/[\s.,;:-]+$/, "").trim());

const GUESS: [string, RegExp][] = [
  ["reminder", /\bremind\b/i], ["income", /^(?:i )?got (?:₹|rs\.? ?)?[\d,.]+k? from\b|\b(received|got paid|salary|stipend|credited|earned|refund(?:ed)?|paid me|sent me)\b/i], ["balance", /\b(balance|i have .*\bin\b|left in|in my (?:bank|account|wallet))\b/i],
  ["body", /\b(weigh(?:t|ed)?|slept|\d+\s*steps|glass(?:es)? of water)\b/i], ["exam", /\b(exam|paper|midterm|end ?sem|quiz)\b/i], ["application", /\b(applied (?:to|at|for)|interview (?:at|with)|internship at)\b/i],
  ["expense", /\b(spent|paid|bought|cost|bill|₹|rs\.?|rupees)\b|₹/i], ["person", /\bbirthday\b/i], ["habit", /\b(every day|daily|times a week|new habit)\b/i], ["note", /^\s*note\b|\n/i],
];

/** Which form a sentence is for, by the words in it. A task when nothing says otherwise. */
export const guessForm = (text: string): string => GUESS.find(([, re]) => re.test(text))?.[0] ?? "task";

/** What can be read out of a sentence by rule. Fills less than a model would, and never guesses. */
export function fillByRule(text: string, id: unknown, tz: string, now = new Date()): Filled | null {
  const t = text.trim();
  if (!t) return null;
  const form = formAt(id) ?? formAt(guessForm(t))!, v: Values = {};
  let rest = t;
  const time = form.fields.find((x) => x.type === "when" || x.type === "date");
  if (time) {
    const w = readWhen(rest, tz, now);
    if (w.at) {
      const past = form.id === "expense" || form.id === "income";
      if (time.type === "when") v[time.key] = w.at.toISOString(); else if (!past || w.at.getTime() <= now.getTime() + 86_400_000) v[time.key] = past && w.at > now ? tzDay(now) : tzDay(w.at);
      rest = w.rest;
    }
    if ((form.id === "expense" || form.id === "income") && /\byesterday\b/i.test(rest)) { v[time.key] = tzDay(new Date(now.getTime() - 86_400_000)); rest = rest.replace(/\byesterday\b/i, " "); }
  }
  // Three that people say the same way every time, so they need no reading.
  if (form.id === "holding") {
    const m = /([\d,.]+)\s*(?:shares?|units?|coins?)?\s*(?:of\s+)?([a-z][\w&.\- ]*?)(?:\s+(?:at|@|for)\s*(?:₹|rs\.?|inr|\$)?\s*([\d,.]+).*)?$/i.exec(t), n = (x?: string) => Number((x ?? "").replace(/,/g, ""));
    if (m) { Object.assign(v, { symbol: m[2].trim().toUpperCase(), kind: /^(btc|eth|sol|doge|xrp|ada|bitcoin|ethereum)$/i.test(m[2].trim()) ? "crypto" : "stock" }); if (n(m[1]) > 0) v.qty = n(m[1]); if (n(m[3]) > 0) v.avgCost = n(m[3]); return { form: form.id, values: v, missing: missingFrom(form, v) }; }
  }
  if (form.id === "application") {
    const m = /(?:applied|applying|apply)?\s*(?:to|at)\s+(.+?)\s+(?:for|as)\s+(?:an?\s+|the\s+)?(.+)$/i.exec(strip(rest));
    if (m) { Object.assign(v, { company: m[1], role: m[2] }); return { form: form.id, values: v, missing: missingFrom(form, v) }; }
  }
  if (form.id === "person" || form.id === "job") {
    const m = /\bevery\s+(?:(\d+|two|three|four|six)\s+)?(day|week|fortnight|month|year)s?\b/i.exec(rest), words: Record<string, number> = { two: 2, three: 3, four: 4, six: 6 }, days: Record<string, number> = { day: 1, week: 7, fortnight: 14, month: 30, year: 365 };
    if (m) { v.every = (words[m[1]?.toLowerCase()] ?? (Number(m[1]) || 1)) * days[m[2].toLowerCase()]; rest = rest.replace(m[0], " ").replace(/\s+/g, " ").trim(); }
  }
  const cash = form.fields.find((x) => x.type === "money");
  if (cash) { const m = takeMoney(rest); if (m) { v[cash.key] = m.n; rest = m.rest; } }
  if (form.id === "body") {
    const find = (re: RegExp) => { const m = re.exec(t); return m ? Number(m[1].replace(/,/g, "")) : null; };
    const put = (k: string, n: number | null) => { if (n) v[k] = n; };
    put("weightKg", find(/weigh(?:t|ed)?\D{0,8}([\d.]+)/i) ?? find(/([\d.]+)\s*kg/i)); put("sleepHours", find(/slept\D{0,8}([\d.]+)/i)); put("steps", find(/([\d,]+)\s*steps/i)); put("waterMl", find(/([\d,]+)\s*ml/i));
    return Object.keys(v).length ? { form: form.id, values: v, missing: [] } : null;
  }
  if (form.id === "income") v.kind = SOURCES.find((s) => new RegExp(`\\b${s}\\b`, "i").test(t)) ?? "other";
  if (form.id === "balance") rest = rest.replace(/\b(?:my|i have|there(?:'s| is)|balance|now|is|in|left|account|the)\b/gi, " ").replace(/\s+/g, " ").trim();
  const long = form.id === "note" ? "content" : form.fields.find((x) => x.type === "text")?.key, said = form.id === "note" ? t.replace(/^\s*note(?: that)?:?\s*/i, "") : strip(rest);
  if (long && said) v[long] = said;
  for (const k of Object.keys(v)) if (v[k] === "") delete v[k];
  return Object.keys(v).length ? { form: form.id, values: v, missing: missingFrom(form, v) } : null;
}

/* ── saving ─────────────────────────────────────────────────────────────── */

/** Where a filled form goes. A day with no hour is the evening for a task and the morning for the rest. */
export function requestFor(id: string, v: Values, noon: (day: string, hour: number) => string): { url: string; body: Record<string, unknown> } | null {
  const at = (k: string, hour: number) => (typeof v[k] === "string" && DAY.test(v[k] as string) ? noon(v[k] as string, hour) : v[k]);
  switch (id) {
    case "expense": return { url: "/api/expenses", body: { amount: v.amount, merchant: v.merchant || "Cash", category: v.category || "other", ...(v.date ? { date: v.date } : {}), recurring: v.recurring === true } };
    case "income": return { url: "/api/money", body: { action: "in", ...v } };
    case "balance": return { url: "/api/money", body: { action: "balance", ...v } };
    case "task": return { url: "/api/task", body: { title: v.title, ...(v.dueAt ? { dueAt: at("dueAt", 18) } : {}) } };
    case "reminder": return { url: "/api/voice/tool", body: { name: "create_reminder", args: { text: v.text, remindAt: at("remindAt", 9) } } };
    case "event": { const start = String(at("start", 9)); return { url: "/api/calendar", body: { summary: v.summary, start, end: new Date(Date.parse(start) + (Number(v.minutes) || 60) * 60_000).toISOString(), ...(v.location ? { location: v.location } : {}) } }; }
    case "note": return { url: "/api/note", body: { title: v.title || String(v.content).split("\n")[0].slice(0, 80), content: v.content } };
    case "body": return { url: "/api/health", body: { ...v } };
    case "habit": return { url: "/api/habits", body: { action: "add", name: v.name, perWeek: Math.max(1, Math.min(7, Number(v.perWeek) || 7)) } };
    case "exam": return { url: "/api/exam", body: { subject: v.subject, at: at("at", 9), syllabus: v.syllabus ?? "" } };
    case "application": return { url: "/api/career", body: { stage: "applied", source: "manual", ...v } };
    case "decision": return { url: "/api/decisions", body: { ...v, confidence: Math.max(50, Math.min(99, Number(v.confidence) || 70)), reviewAt: at("reviewAt", 9) } };
    case "asset": return { url: "/api/assets", body: { ...v } };
    case "holding": return { url: "/api/portfolio", body: { kind: "stock", ...v } };
    case "product": return { url: "/api/products", body: { sort: "app", stage: "building", ...v } };
    case "person": return { url: "/api/upkeep?side=people", body: { every: 14, ...v } };
    case "job": return { url: "/api/upkeep?side=house", body: { ...v } };
    default: return null;
  }
}
