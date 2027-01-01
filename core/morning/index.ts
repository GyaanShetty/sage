import { addDays } from "@/core/habits";

/**
 * The morning block: what is in it, in what order, and for how long.
 *
 * It used to be six newspapers, a problem and a video, one after another. Most
 * of a good morning is not reading, so the papers are one step now and the day,
 * the body and a few written lines are steps too.
 */
export const STEPS = [
  { id: "plan", name: "Today", say: "Three that matter", min: 5 },
  { id: "body", name: "Body", say: "Water, sleep, habits", min: 5 },
  { id: "mail", name: "Mail", say: "What needs you", min: 6 },
  { id: "papers", name: "Papers", say: "Six front pages", min: 10 },
  { id: "watch", name: "Watch", say: "New videos", min: 10 },
  { id: "code", name: "Problem", say: "One a day", min: 25 },
  { id: "write", name: "Write", say: "A few lines", min: 5 },
  { id: "brief", name: "Brief", say: "All of it, joined up", min: 4 },
] as const;
export type StepId = (typeof STEPS)[number]["id"];
export interface Put { id: StepId; min: number; on: boolean }
export const stepOf = (id: StepId) => STEPS.find((s) => s.id === id)!;
export const isStep = (v: unknown): v is StepId => STEPS.some((s) => s.id === v);

/** Whatever was stored, made safe. A step gained since waits, switched off, at the end. */
export function tidySetup(raw: unknown): Put[] {
  const out: Put[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const p = (x ?? {}) as Partial<Put>;
    if (isStep(p.id) && !out.some((o) => o.id === p.id)) out.push({ id: p.id, min: Math.min(120, Math.max(1, Math.round(Number(p.min)) || stepOf(p.id).min)), on: p.on !== false });
  }
  const fresh = !out.length;
  for (const s of STEPS) if (!out.some((o) => o.id === s.id)) out.push({ id: s.id, min: s.min, on: fresh });
  if (!out.some((o) => o.on)) out[0].on = true;
  return out;
}
export function moveStep(all: Put[], id: StepId, by: 1 | -1): Put[] {
  const i = all.findIndex((p) => p.id === id), j = i + by;
  if (i < 0 || !all[j]) return all;
  const out = [...all]; [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export interface Run {
  day: string; done: StepId[];
  /** Seconds spent on each. */ spent: Partial<Record<StepId, number>>;
  top: { text: string; task?: string }[];
  words: string[];
  began: string | null; ended: string | null;
}
export const newRun = (day: string): Run => ({ day, done: [], spent: {}, top: [], words: [], began: null, ended: null });
const iso = (v: unknown) => (typeof v === "string" && !Number.isNaN(Date.parse(v)) ? v : null);

/** One change laid over the run, so a phone and a laptop open at once do not undo each other. */
export function tidyRun(had: Run, raw: unknown): Run {
  const r = (raw ?? {}) as Record<string, unknown>, out: Run = { ...newRun(had.day), ...had };
  if (r.reset === true) return { ...newRun(had.day), words: out.words };
  if (isStep(r.finish) && !out.done.includes(r.finish)) out.done = [...out.done, r.finish];
  if (isStep(r.undo)) { out.done = out.done.filter((d) => d !== r.undo); out.ended = null; }
  const s = r.spent as { id?: unknown; sec?: unknown } | undefined, sec = Math.round(Number(s?.sec));
  // Left open all night is not a long read.
  if (isStep(s?.id) && sec > 0) out.spent = { ...out.spent, [s.id]: Math.min(4 * 3600, (out.spent[s.id] ?? 0) + Math.min(sec, 3600)) };
  if (Array.isArray(r.top)) out.top = r.top.map((t) => t as Run["top"][number]).filter((t) => typeof t?.text === "string" && t.text.trim()).slice(0, 3).map((t) => ({ text: t.text.trim().slice(0, 200), ...(typeof t.task === "string" ? { task: t.task.slice(0, 80) } : {}) }));
  if (Array.isArray(r.words)) out.words = r.words.slice(0, 3).map((w) => (typeof w === "string" ? w.slice(0, 4000) : ""));
  if (!out.began && iso(r.began)) out.began = iso(r.began);
  if (r.ended !== undefined) out.ended = iso(r.ended);
  return out;
}

/** Mornings finished in a row. Today not being done yet breaks nothing. */
export function streakOf(days: string[], today: string): number {
  const had = new Set(days);
  let d = had.has(today) ? today : addDays(today, -1), n = 0;
  while (had.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
/** When it will be over, if each step left takes what it was given. */
export const leftOf = (setup: Put[], run: Run): number => setup.filter((p) => p.on && !run.done.includes(p.id)).reduce((n, p) => n + Math.max(60, p.min * 60 - (run.spent[p.id] ?? 0)), 0);

export const ASKS = ["What would make today good?", "What is on your mind?", "What did you learn yesterday?"] as const;
/** The morning as it goes into the day's own note. */
export function asNote(run: Run): string {
  const mins = Math.round(Object.values(run.spent).reduce((a, b) => a + (b ?? 0), 0) / 60), out: string[] = ["## Morning"];
  if (mins) out.push(`${run.done.length} step${run.done.length === 1 ? "" : "s"} in ${mins} minute${mins === 1 ? "" : "s"}.`);
  if (run.top.length) out.push("", ...run.top.map((t) => `- [ ] ${t.text}`));
  run.words.forEach((w, i) => { if (w.trim()) out.push("", `**${ASKS[i]}**`, w.trim()); });
  return out.join("\n");
}
