"use client";

import Dexie, { type Table } from "dexie";
import { noteEntry, type Entry } from "@/core/brain";
import type { Doc } from "@/core/brain/md";
import { docToMd } from "@/core/brain/md";
import { about, answer, freshRow, held, keeps, moved, PAGES_KEPT, READS, squash, tasksWith, withOps, type NoteRow, type Op } from "@/core/offline";
import { canon, stamp } from "@/core/offline/merge";
import { tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { lineNow, raw, setLine } from "./offline";

/** What is kept on this device: the last answers, every note whole, and the changes that have not been sent. */
class Kept extends Dexie {
  reads!: Table<{ url: string; json: unknown; at: number }, string>;
  notes!: Table<NoteRow, string>;
  ops!: Table<Op, number>;
  constructor() { super("sage-offline"); this.version(1).stores({ reads: "url", notes: "id", ops: "++n" }); }
}
const db = new Kept(), PAGES = "sage-pages", STATIC = "sage-static", FROM = "sage-notes-from", AHEAD = "sage-ahead", BUILT = "sage-pages-of";
/** Said loosely: a document inside a document is more than the types can follow. */
const edit = (id: string, by: { content: unknown; updatedAt?: string }) => (db.notes as unknown as Table<{ id: string; content: unknown; updatedAt?: string }, string>).update(id, by);
const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { "content-type": "application/json", "x-sage-kept": "1" } });
const lock = <T,>(name: string, work: () => Promise<T>): Promise<T> => (navigator.locks ? (navigator.locks.request(name, work) as Promise<T>) : work());
const count = async () => { const all = await db.ops.toArray(); setLine({ waiting: all.filter((o) => !o.bad).length, stuck: all.filter((o) => o.bad).length }); };

/* ── reading ────────────────────────────────────────────────────────────── */

async function known(path: string): Promise<unknown> {
  const note = /^\/api\/note\/([\w-]+)$/.exec(path)?.[1];
  if (!note) return (await db.reads.get(path))?.json;
  const n = await db.notes.get(note);
  if (n) return { ok: true, data: n };
  const o = (await db.ops.toArray()).find((x) => x.url === "/api/brain" && about(x) === note && x.method === "POST");
  return o ? { ok: true, data: freshRow(o, []) } : undefined;
}
/** The last answer, with what is waiting put in. */
export async function kept(path: string): Promise<Response | null> {
  const j = await known(path);
  return j === undefined ? null : json(withOps(path, j, await db.ops.orderBy("n").toArray()));
}
/** An answer that has only now arrived doesn't know of what is waiting. */
export async function over(path: string, res: Response): Promise<Response> {
  if (!res.ok) { const old = res.status === 404 ? await kept(path) : null; return old ?? res; }
  const j = await res.clone().json().catch(() => undefined);
  return j === undefined ? res : json(withOps(path, j, await db.ops.orderBy("n").toArray()));
}
/** A list that came with the page, brought up to what this device knows. */
export async function tasks<T extends { id: string; title: string; status: string; dueAt: string | null }>(list: T[]): Promise<T[]> {
  const had = ((await known("/api/task")) as { data?: T[] } | undefined)?.data ?? [], ids = new Set(list.map((t) => t.id)), live = new Set(had.map((t) => t.id));
  const open = (t: T) => t.status !== "done" && t.status !== "cancelled", kept = navigator.onLine || !had.length ? list : [...had.filter((t) => !ids.has(t.id)).map((t) => ({ priority: 2, ...t })), ...list.map((t) => (open(t) && !live.has(t.id) ? { ...t, status: "done" } : t))];
  return tasksWith(kept, await db.ops.orderBy("n").filter((o) => !o.bad).toArray());
}
async function took(path: string, j: unknown, at = Date.now()) {
  if ((j as { ok?: boolean } | null)?.ok !== true || ((await db.reads.get(path))?.at ?? 0) > at) return;
  await db.reads.put({ url: path, json: j, at });
}
/** What a page has just read, kept for when it can't. An older answer never covers a newer one. */
export async function saw(path: string, res: Response, at: number): Promise<void> {
  const j = await res.json().catch(() => null) as { ok?: boolean; data?: NoteRow } | null;
  if (!/^\/api\/note\//.test(path)) return took(path, j, at);
  const had = j?.data?.id ? await db.notes.get(j.data.id) : undefined;
  if (j?.ok && j.data && !(had && Date.parse(had.updatedAt) > at)) await db.notes.put(j.data);
}

/* ── changing ───────────────────────────────────────────────────────────── */

const entries = async (): Promise<Entry[]> => ((withOps("/api/brain", await known("/api/brain"), await db.ops.orderBy("n").toArray()) as { data?: Entry[] } | undefined)?.data ?? []);
async function put(next: Op) {
  await lock("sage-ops", async () => {
    const had = await db.ops.orderBy("n").toArray(), { into } = squash(had, next);
    await db.ops.put(into);
  });
  await count();
}
let soon: ReturnType<typeof setTimeout> | null = null;
const later = (ms: number) => { if (soon) clearTimeout(soon); soon = setTimeout(() => { soon = null; void send(); }, ms); };

/** Keep a change, and say what the server would have said. Null when it is not one that can wait. */
export async function keep(method: string, path: string, body: Record<string, unknown> | null): Promise<Response | null> {
  const op = held(method, path, body, () => crypto.randomUUID(), new Date(), tzDay());
  if (!op) return null;
  let today: NoteRow | null = null;
  const all = path === "/api/brain" ? await entries() : [];
  if (op.body?.op === "today") {
    const e = all.find((x) => x.day === op.body!.day), j = e && (await kept(`/api/note/${e.id}`).then((r) => r?.json())) as { data?: NoteRow } | undefined;
    today = j?.data ?? null;
    if (today) { op.body.id = today.id; if (!op.body.md) return json(answer(op, all, today)); }
  }
  if (path === "/api/health/gym") {
    // What this device knew of, so a set from another one is told apart from one taken out here.
    const day = op.body!.day, g = (await known(path)) as { data?: { sessions: { day: string; log?: { at: string }[] }[] } } | undefined;
    op.body!.had = (g?.data?.sessions.find((s) => s.day === day && s.log)?.log ?? []).map((s) => new Date(s.at).toISOString());
  }
  await put(op);
  if (navigator.onLine) later(1500);
  return json(answer(op, all, today));
}

export interface Saved { ok: boolean; waiting?: boolean; /** The note as it now stands, when somebody else had changed it too. */ content?: Doc }
/**
 * A note, as the editor now has it, and what it was when the editor got it.
 * `leaving` is for a page on its way out: it is written down here first, since
 * nobody will be there to hear whether it arrived.
 */
export async function saveNote(id: string, content: Doc, was: Doc, leaving = false): Promise<Saved> {
  const op = (): Op => ({ method: "PATCH", url: `/api/note/${id}`, body: { content, was }, at: new Date().toISOString(), what: "A note" });
  const hold = async (): Promise<Saved> => { const t = (await db.notes.get(id))?.title; await put({ ...op(), ...(t ? { what: `Note: ${t}` } : {}) }); if (navigator.onLine) later(4000); return { ok: true, waiting: true }; };
  if (!navigator.onLine) return hold().catch(() => ({ ok: false }));
  if (lineNow().waiting && (await db.ops.toArray()).some((o) => !o.bad && about(o) === id)) return hold().catch(() => ({ ok: false }));
  const sending = leaving ? db.ops.add(op()) : null;
  const go = (body: string) => fetch(`/api/note/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body, keepalive: body.length < 60_000, signal: AbortSignal.timeout(25_000) });
  try {
    let r = await go(JSON.stringify({ content, from: stamp(was) }));
    if (r.status === 409) r = await go(JSON.stringify({ content, was }));
    const j = await r.json().catch(() => null) as { ok?: boolean; data?: { content?: Doc } } | null;
    if (r.ok && j?.ok) { if (sending) await sending.then((n) => db.ops.delete(n!)); const now = j.data?.content ?? content; void edit(id, { content: now, updatedAt: new Date().toISOString() }); return { ok: true, ...(j.data?.content ? { content: j.data.content } : {}) }; }
    // Written down above if the page was leaving, and sent when it is next opened.
    if (sending) { await count(); return { ok: true, waiting: true }; }
    return r.status >= 500 || r.status === 401 ? hold() : { ok: false };
  } catch { if (sending) { await count(); return { ok: true, waiting: true }; } return hold().catch(() => ({ ok: false })); }
}

/* ── sending ────────────────────────────────────────────────────────────── */

const tell = (name: string, detail: unknown) => dispatchEvent(new CustomEvent(name, { detail }));
/** Everything waiting, in the order it was done. Another tab may be at it already. */
export async function send(): Promise<void> {
  if (!navigator.onLine) return;
  const work = async () => {
    let sent = 0;
    for (;;) {
      const o = (await db.ops.orderBy("n").toArray()).find((x) => !x.bad);
      if (!o) break;
      let res: Response;
      try { res = await raw(o.url, { method: o.method, ...(o.body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(o.body) } : {}), signal: AbortSignal.timeout(30_000) }); }
      catch { setLine({ online: navigator.onLine }); later(30_000); break; }
      if (res.status === 401) { setLine({ signin: true }); break; }
      if (res.status >= 500 || res.status === 429 || res.status === 408) { later(60_000); break; }
      const j = await res.json().catch(() => null) as { ok?: boolean; error?: string; data?: { id?: string; content?: Doc } } | null, content = o.body?.content as Doc | undefined, id = about(o);
      setLine({ online: true, signin: false });
      const lost = res.status === 404 && content;
      await lock("sage-ops", async () => {
        const now = await db.ops.get(o.n!);
        // It was changed again while it was on its way, so that part is still to go.
        if (now && canon(now) !== canon(o) && res.ok) {
          const body = { ...now.body, ...(content ? { was: content } : {}), ...(Array.isArray(o.body?.log) ? { had: (o.body.log as { at: string }[]).map((s) => new Date(s.at).toISOString()) } : {}) };
          await db.ops.put({ ...now, body }); return;
        }
        if (lost) { const was = await db.notes.get(id); await db.ops.put({ ...o, method: "POST", url: "/api/brain", what: "A note brought back", body: { op: "add", id: crypto.randomUUID(), title: was?.title ?? "Brought back", md: docToMd(content) } }); return; }
        if (!res.ok && res.status !== 404) { await db.ops.update(o.n!, { bad: j?.error ?? "The server would not take it." }); return; }
        await db.ops.delete(o.n!);
        const real = j?.data?.id;
        if (o.body?.op === "today" && real && real !== id) { for (const x of moved(await db.ops.toArray(), id, real)) await db.ops.put(x); await db.notes.delete(id); tell("sage:note-moved", { from: id, to: real }); }
      });
      if (res.ok && content) { const now = j?.data?.content ?? content; await edit(id, { content: now }); tell("sage:note", { id, sent: content, content: now }); }
      if (res.ok || res.status === 404) sent++;
      await count();
    }
    if (sent) { await refresh(); notifyDataChanged(); }
    await count();
  };
  await (navigator.locks ? navigator.locks.request("sage-send", { ifAvailable: true }, async (l) => { if (l) await work(); }) : work());
}
export const waiting = () => db.ops.orderBy("n").toArray();
export async function throwAway(n: number): Promise<void> { await db.ops.delete(n); await count(); notifyDataChanged(); }
export async function tryAgain(n: number): Promise<void> { await db.ops.update(n, { bad: undefined }); await count(); await send(); }

/* ── getting ready ──────────────────────────────────────────────────────── */

const get = async (url: string) => { const r = await raw(url, { cache: "no-store", signal: AbortSignal.timeout(25_000) }); return r.ok && !r.redirected ? r : null; };
async function inTurn<T>(list: readonly T[], at: number, work: (x: T) => Promise<unknown>) { let i = 0; await Promise.all(Array.from({ length: at }, async () => { while (i < list.length) await work(list[i++]).catch(() => undefined); })); }

async function notes(): Promise<void> {
  for (let i = 0; i < 20; i++) {
    const since = localStorage.getItem(FROM) ?? "", r = await get(`/api/offline?since=${encodeURIComponent(since)}`);
    const d = (await r?.json())?.data as { notes: NoteRow[]; next: string | null; more: boolean } | undefined;
    if (!d) return;
    await db.notes.bulkPut(d.notes);
    if (d.next) localStorage.setItem(FROM, d.next);
    if (!d.more || !d.next || d.next === since) break;
  }
  // What is no longer in the list has been deleted.
  const list = (await db.reads.get("/api/brain"))?.json as { data?: Entry[] } | undefined;
  if (list?.data?.length) { const live = new Set(list.data.map((e) => e.id)); await db.notes.filter((n) => !live.has(n.id)).delete(); }
}
async function refresh(): Promise<void> {
  await inTurn(READS, 3, async (u) => { const r = await get(u); if (r) await took(u, await r.json()); });
  await notes().catch(() => undefined);
}

/** The pages themselves, and every file they are made of. */
async function pages(): Promise<void> {
  const files = new Set<string>(), put = await caches.open(PAGES), shelf = await caches.open(STATIC);
  const look = (t: string) => { for (const m of t.matchAll(/(?:\/_next\/)?static\/(?:chunks|css|media)\/[\w./%@()[\]~-]+\.(?:js|css|woff2)/g)) files.add(m[0].startsWith("/_next/") ? m[0] : `/_next/${m[0]}`); };
  let whole = true;
  await inTurn(PAGES_KEPT, 2, async (p) => { const r = await get(p); if (!r) { whole = false; return; } look(await r.clone().text()); await put.put(p, r); });
  // And what this page has fetched since it opened, which its HTML doesn't name.
  for (const e of performance.getEntriesByType("resource")) { const u = new URL(e.name); if (u.origin === location.origin && u.pathname.startsWith("/_next/static/")) files.add(u.pathname); }
  const fetchAll = (list: string[]) => inTurn(list, 6, async (f) => {
    let r: Response | null | undefined = await shelf.match(f);
    if (!r) { r = await raw(f); if (!r.ok) { whole = false; return; } await shelf.put(f, r.clone()); }
    if (f.endsWith(".css")) for (const m of (await r.text()).matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) files.add(new URL(m[1], new URL(f, location.origin)).pathname);
  });
  const first = [...files]; await fetchAll(first); await fetchAll([...files].filter((f) => !first.includes(f)));
  if (!whole) return;
  // Files of older versions go after two weeks, by when no kept page asks for them.
  for (const q of await shelf.keys()) { const r = await shelf.match(q), t = Date.parse(r?.headers.get("date") ?? ""); if (!files.has(new URL(q.url).pathname) && Date.now() - t > 14 * 864e5) await shelf.delete(q); }
  localStorage.setItem(BUILT, `${built()} ${tzDay()}`);
}
const built = () => (document.querySelector<HTMLScriptElement>("script[src*='/webpack-']")?.src ?? "").split("/").pop() ?? "";

/** Read ahead, now and then, while there is a line. */
export async function ahead(): Promise<void> {
  await count();
  if (!navigator.onLine || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
  if (lineNow().waiting) await send();
  await (navigator.locks ? navigator.locks.request("sage-ahead", { ifAvailable: true }, async (l) => { if (l) await read(); }) : read());
}
async function read() {
  if (Date.now() - (Number(localStorage.getItem(AHEAD)) || 0) > 10 * 60_000) { await refresh(); localStorage.setItem(AHEAD, String(Date.now())); }
  if ("caches" in window && localStorage.getItem(BUILT) !== `${built()} ${tzDay()}`) {
    // Parts that pages only fetch when they are used, and would miss.
    await Promise.allSettled([import("katex"), import("katex/dist/katex.min.css"), import("@/components/later-all")]);
    // The book reader is a megabyte, so only for somebody who has opened a book here.
    if (await caches.has("sage-books")) await import("@/features/reader/engine").then((m) => m.warm()).catch(() => undefined);
    await pages();
  }
}
/** Nothing of it stays. Changes not yet sent go too, unless the session only ran out. */
export async function forget(all: boolean): Promise<void> {
  await Promise.all([db.reads.clear(), db.notes.clear(), ...(all ? [db.ops.clear()] : []), "caches" in window ? Promise.all([caches.delete(PAGES), caches.delete("sage-books"), caches.delete("sage-v6")]) : null]);
  for (const k of [FROM, AHEAD, BUILT]) localStorage.removeItem(k);
  await count();
}
export { keeps, noteEntry };
