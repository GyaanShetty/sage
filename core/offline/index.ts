import { cleanTitle, freeTitle, key, noteEntry, type Entry } from "@/core/brain";
import { mdToDoc, type Doc } from "@/core/brain/md";
import { sessionOf, type Session, type SetLog } from "@/core/health/lift";
import { mergeDocs } from "./merge";

/**
 * What can be done without a connection.
 *
 * Tasks, notes, study cards and gym sets. Each is saved on the device and sent
 * when there is a line again. Anything that needs a model, a market or a
 * mailbox still fails there and then, as it should.
 *
 * Every change in here can be sent twice and count once, because a request
 * whose answer never came may still have arrived.
 */
export interface Op {
  n?: number; method: string; url: string; body: Record<string, unknown> | null;
  /** When it was done, which is not when it is sent. */ at: string;
  /** For saying what is waiting. */ what: string;
  /** Set when the server would not have it. */ bad?: string;
}
export interface NoteRow { id: string; kind: string; title: string; content: Doc; updatedAt: string; journalDate: string | null }

/** Read ahead, so the pages open with something in them. */
export const READS = ["/api/ideas", "/api/brain", "/api/task", "/api/task/matrix", "/api/review", "/api/health/gym", "/api/fitness", "/api/fitness/routines", "/api/fitness/pack", "/api/health?days=30", "/api/habits", "/api/life", "/api/home/yours", "/api/reader"] as const;
export const PAGES_KEPT = ["/dashboard", "/board", "/workspace", "/review", "/fitness", "/reader", "/scan", "/lecture", "/ideas"] as const;
export const keeps = (url: string): boolean => (READS as readonly string[]).includes(url) || /^\/api\/note\/[\w-]{8,60}$/.test(url) || /^\/api\/reader\?id=[\w-]{8,60}$/.test(url);

const TASK = /^\/api\/task\/([\w-]{8,60})$/, NOTE = /^\/api\/note\/([\w-]{8,60})$/;
const str = (v: unknown) => (typeof v === "string" ? v : "");
const named = (what: string, s: unknown) => { const t = str(s).trim(); return t ? `${what}: ${t.length > 50 ? `${t.slice(0, 48)}…` : t}` : what; };

/** The change as it will be kept, or null for one that can't wait. What the server would have made up is decided here. */
export function held(method: string, url: string, b: Record<string, unknown> | null, id: () => string, now: Date, day: string): Op | null {
  const op = (what: string, body: Op["body"]): Op => ({ method, url, body, at: now.toISOString(), what });
  if (method === "POST" && url === "/api/task" && str(b?.title)) return op(named("Task", b!.title), { ...b, id: str(b!.id) || id() });
  if (TASK.test(url)) {
    if (method === "DELETE") return op("A task deleted", null);
    if (method === "PATCH" && b && b.timer === undefined) return op(b.status === "done" ? "A task finished" : "A task changed", { ...b, at: now.toISOString() });
  }
  if (method === "POST" && url === "/api/review" && str(b?.id) && typeof b!.grade === "number") return op("A card answered", { ...b, at: now.toISOString() });
  if (method === "PUT" && url === "/api/health/gym" && Array.isArray(b?.log) && str(b!.day)) return op(`Gym, ${b!.day}`, { ...b });
  if (method === "DELETE" && NOTE.test(url)) return op("A note deleted", null);
  if (method === "POST" && url === "/api/brain" && b) {
    if (b.op === "add") return op(named("Note", b.title), { ...b, id: str(b.id) || id() });
    if (b.op === "today") return op("Today's note", { ...b, id: str(b.id) || id(), day: str(b.day) || day, late: true });
    if (b.op === "rename" && str(b.id)) return op(named("Renamed", b.title), { ...b });
    if (b.op === "shelve" && str(b.id)) return op("A note moved", { ...b });
  }
  return null;
}

/** What it is about. Two changes to one thing go in the order they were made. */
export const about = (o: Pick<Op, "method" | "url" | "body">): string => {
  const t = TASK.exec(o.url) ?? NOTE.exec(o.url);
  return t ? t[1] : o.url === "/api/health/gym" ? `gym ${o.body?.day}` : str(o.body?.id) || o.url;
};

/** Ten versions of one day's sets are one version. Returns the list to keep, with `next` in it somewhere. */
export function squash(ops: Op[], next: Op): { ops: Op[]; into: Op } {
  const i = ops.findLastIndex((o) => about(o) === about(next)), was = ops[i];
  const same = was && was.method === next.method && was.url === next.url && !was.bad && was.body && next.body && (next.url === "/api/health/gym" || TASK.test(next.url) || NOTE.test(next.url));
  if (!same) return { ops: [...ops, next], into: next };
  // What it started from stays what it was the first time.
  const from = Object.fromEntries(["was", "had"].filter((k) => k in was.body!).map((k) => [k, was.body![k]]));
  const into: Op = { ...was, at: next.at, what: next.what, body: { ...was.body, ...next.body, ...from } };
  return { ops: ops.map((o, j) => (j === i ? into : o)), into };
}

/* ── a kept answer, with what is waiting put into it ────────────────────── */

const row = (o: Op, title: string): NoteRow => ({ id: str(o.body!.id), kind: "doc", title, content: mdToDoc(str(o.body!.md)), updatedAt: o.at, journalDate: null });
const dayRow = (o: Op): NoteRow => { const d = str(o.body!.day); return { id: str(o.body!.id), kind: "journal", title: new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }), content: { type: "doc", content: str(o.body!.md) ? mdToDoc(str(o.body!.md)).content : [] }, updatedAt: o.at, journalDate: `${d}T00:00:00.000Z` }; };
export const freshRow = (o: Op, all: Pick<Entry, "title">[]): NoteRow => (o.body!.op === "today" ? dayRow(o) : row(o, freeTitle(all as Entry[], cleanTitle(str(o.body!.title)) || "Untitled")));

function brain(all: Entry[], ops: Op[]): Entry[] {
  let out = all;
  const set = (id: string, f: (e: Entry) => Entry) => { out = out.map((e) => (e.id === id ? f(e) : e)); };
  for (const o of ops) {
    const id = about(o), b = o.body;
    if (o.method === "DELETE") out = out.filter((e) => e.id !== id);
    else if (NOTE.test(o.url) && b?.content) set(id, (e) => ({ ...noteEntry({ id, title: e.title, kind: e.what === "day" ? "journal" : "doc", content: b.content, updatedAt: o.at, journalDate: e.day }), folder: e.folder, pinned: e.pinned }));
    else if (b?.op === "rename") set(id, (e) => ({ ...e, title: cleanTitle(str(b.title)) || "Untitled" }));
    else if (b?.op === "shelve") set(id, (e) => ({ ...e, ...(typeof b.folder === "string" ? { folder: b.folder } : {}), ...(typeof b.pinned === "boolean" ? { pinned: b.pinned } : {}) }));
    else if (b?.op === "today" && out.some((e) => e.day === b.day)) { if (b.md) out = out.map((e) => (e.day === b.day ? { ...e, text: `${e.text}\n${b.md}`, at: o.at } : e)); }
    else if ((b?.op === "add" || b?.op === "today") && !out.some((e) => e.id === id)) out = [{ ...noteEntry(freshRow(o, out)), folder: str(b.folder) }, ...out];
  }
  return out;
}

type T = { id: string; title: string; status: string; dueAt: string | null; priority?: number };
/** Tasks, as a list of any of the shapes they are read in. `open` leaves out the finished ones. */
export function tasksWith<X extends T>(list: X[], ops: Op[], open = false): X[] {
  let out = list;
  for (const o of ops) {
    const id = about(o), b = o.body;
    if (o.method === "POST" && o.url === "/api/task") { if (!out.some((t) => t.id === id)) out = [{ id, title: str(b!.title), status: "todo", dueAt: str(b!.dueAt) || null, priority: typeof b!.priority === "number" ? b!.priority : 2 } as unknown as X, ...out]; }
    else if (!TASK.test(o.url)) continue;
    else if (o.method === "DELETE") out = out.filter((t) => t.id !== id);
    else out = out.map((t) => (t.id === id ? { ...t, ...(b!.title ? { title: str(b!.title) } : {}), ...(b!.status ? { status: str(b!.status) } : {}), ...(b!.dueAt !== undefined ? { dueAt: b!.dueAt as string | null } : {}) } : t));
  }
  return open ? out.filter((t) => t.status !== "done" && t.status !== "cancelled") : out;
}

/** `json` as the server last gave it, and as it would be had it heard the rest. */
export function withOps(url: string, json: unknown, all: Op[]): unknown {
  const j = json as { ok?: boolean; data?: unknown } | null, ops = all.filter((o) => !o.bad);
  if (!j?.ok || !ops.length) return json;
  const give = (data: unknown) => ({ ...j, data });
  if (url === "/api/brain") return give(brain(j.data as Entry[], ops));
  if (url === "/api/task") return give(tasksWith(j.data as T[], ops, true));
  if (url === "/api/task/matrix") return give(Object.fromEntries(Object.entries(j.data as Record<string, T[]>).map(([k, v]) => [k, Array.isArray(v) ? tasksWith(v, ops.filter((o) => o.method !== "POST"), true) : v])));
  if (url === "/api/review") {
    const d = j.data as { cards: { id: string }[]; due: number }, gone = new Set(ops.filter((o) => o.url === "/api/review").map((o) => str(o.body!.id))), cards = d.cards.filter((c) => !gone.has(c.id));
    return give({ ...d, cards, due: Math.max(0, d.due - (d.cards.length - cards.length)) });
  }
  if (url === "/api/health/gym") {
    const d = j.data as { today: string; sessions: Session[] }; let sessions = d.sessions;
    for (const o of ops) {
      if (o.url !== url) continue;
      const day = str(o.body!.day), log = o.body!.log as SetLog[], had = sessions.find((s) => s.day === day && s.log), also = Object.fromEntries((["name", "note", "start"] as const).map((k) => [k, o.body![k] ?? had?.[k]]).filter(([, v]) => v)) as { name?: string; note?: string; start?: string };
      sessions = sessions.filter((s) => s !== had);
      if (log.length) sessions = [{ id: had?.id ?? `waiting-${day}`, day, source: "manual", log, ...sessionOf(log, also), ...also } as Session, ...sessions];
    }
    return give({ ...d, sessions });
  }
  if (url === "/api/life") {
    const d = j.data as { slots?: { task?: string; done?: boolean; text: string }[] };
    return d.slots ? give({ ...d, slots: d.slots.flatMap((s) => { const mine = ops.filter((o) => s.task && about(o) === s.task); if (!mine.length) return [s]; if (mine.some((o) => o.method === "DELETE")) return []; const st = mine.findLast((o) => o.body?.status)?.body?.status; return [st ? { ...s, done: st === "done" } : s]; }) }) : json;
  }
  const n = NOTE.exec(url);
  if (n) return give(ops.reduce((d: NoteRow, o) => (about(o) !== n[1] ? d : o.body?.content ? { ...d, content: o.body.content as Doc, updatedAt: o.at } : o.body?.op === "rename" ? { ...d, title: cleanTitle(str(o.body.title)) || "Untitled" } : d), j.data as NoteRow));
  return json;
}

/** What the page is told when a change is kept: the answer the server would have given. */
export function answer(o: Op, all: Entry[], today: NoteRow | null): unknown {
  const b = o.body, waiting = true;
  if (o.url === "/api/task") return { ok: true, waiting, data: { id: b!.id, title: b!.title, priority: b!.priority ?? 2, ...(b!.dueAt ? { dueAt: b!.dueAt } : {}), mirroredToTickTick: false } };
  if (o.url === "/api/brain" && b?.op === "add") return { ok: true, waiting, data: freshRow(o, all) };
  if (o.url === "/api/brain" && b?.op === "today") { const r = today ?? freshRow(o, all); return { ok: true, waiting, data: today && b.md ? { ...r, content: { type: "doc", content: [...(r.content.content ?? []), ...mdToDoc(str(b.md)).content!] } } : r }; }
  if (o.url === "/api/brain" && b?.op === "rename") return { ok: true, waiting, data: { title: cleanTitle(str(b.title)) || "Untitled", changed: [] } };
  return { ok: true, waiting, data: null };
}

/** Today's note had already been started somewhere else. What was written under the made-up id belongs to that one. */
export const moved = (ops: Op[], from: string, to: string): Op[] => ops.map((o) => (about(o) !== from ? o : { ...o, url: o.url.replace(from, to), body: o.body && o.body.id === from ? { ...o.body, id: to } : o.body }));

/** The day's sets from two devices. `had` is what this one knew of when it lost the line, so a set missing from both is one that was deleted here. */
export function mergeSets(mine: SetLog[], had: string[], theirs: SetLog[]): SetLog[] {
  const at = (s: SetLog) => new Date(s.at).toISOString(), known = new Set([...had, ...mine.map(at)]);
  return [...mine, ...theirs.filter((s) => !known.has(at(s)))].sort((a, b) => at(a).localeCompare(at(b)));
}
export { key, mergeDocs };
