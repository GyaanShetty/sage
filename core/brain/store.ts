import { db, DEFAULT_USER_ID, ensureDefaultUser } from "@/infrastructure/db/supabase";
import type { BoardDoc } from "@/core/board/types";
import { journalDay } from "@/lib/config";
import { boardEntry, cleanFolder, cleanTitle, freeTitle, joinFirst, key, noteEntry, relink, type Entry, type Shelf } from "./index";
import { mergeDocs, stamp } from "@/core/offline/merge";
import { docToMd, mdToDoc, type Doc } from "./md";

const SHELF = "brain.shelf", BOARD = "board.doc", MOST = 1000;
/** Under what one response may carry, with room for the rest of each entry. */
const ROOM = 2_600_000;
export interface NoteRow { id: string; kind: string; title: string; content: Doc; updatedAt: string; journalDate: string | null }

async function readShelf(): Promise<Shelf> {
  const { data } = await db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", SHELF).limit(MOST);
  return Object.fromEntries((data ?? []).map((r) => { const p = r.payload as { item: string; folder?: string; pinned?: boolean }; return [p.item, p]; }));
}
const readNotes = () => db.from("Note").select("id, kind, title, content, updatedAt, journalDate").eq("userId", DEFAULT_USER_ID).order("updatedAt", { ascending: false }).limit(MOST);
const readBoards = () => db.from("Event").select("payload").eq("userId", DEFAULT_USER_ID).eq("type", BOARD).order("createdAt", { ascending: false }).limit(200);

/** Notes, days and boards, the last touched first. Throws rather than calling a failed read an empty brain. */
export async function readBrain(): Promise<Entry[]> {
  const [shelf, notes, boards] = await Promise.all([readShelf(), readNotes(), readBoards()]);
  const bad = notes.error ?? boards.error;
  if (bad) throw new Error(bad.message);
  return [...(notes.data as NoteRow[]).map((n) => noteEntry(n, shelf)), ...boards.data!.map((b) => boardEntry(b.payload as BoardDoc, shelf))].sort((a, b) => b.at.localeCompare(a.at));
}
/** The same, small enough to send: the newest keep all their words. */
export function fitRoom(all: Entry[], room = ROOM): Entry[] {
  return all.map((e) => { const t = e.text.slice(0, room > 0 ? 20_000 : 160); room -= t.length; return t.length === e.text.length ? e : { ...e, text: t }; });
}

/** Put it in a folder, or pin it. One row for each, so two changes at once both hold. */
export async function shelve(item: string, by: { folder?: string; pinned?: boolean }): Promise<void> {
  const id = `brain-shelf-${item}`, { data } = await db.from("Event").select("payload").eq("id", id).eq("userId", DEFAULT_USER_ID).maybeSingle();
  const { error } = await db.from("Event").upsert({ id, userId: DEFAULT_USER_ID, type: SHELF, payload: { ...(data?.payload as object | undefined), item, ...(by.folder !== undefined ? { folder: cleanFolder(by.folder) } : {}), ...(by.pinned !== undefined ? { pinned: by.pinned } : {}) } }, { onConflict: "id" });
  if (error) throw new Error(error.message);
}

/** With an `id` the device made, sending it twice makes one note. */
export async function addNote(title: string, content: Doc, folder = "", id: string = crypto.randomUUID()): Promise<NoteRow> {
  await ensureDefaultUser();
  const row = { id, userId: DEFAULT_USER_ID, kind: "doc", title: cleanTitle(title) || "Untitled", content, updatedAt: new Date().toISOString() };
  const { error } = await db.from("Note").insert(row);
  if (error) throw new Error(error.message);
  if (cleanFolder(folder)) await shelve(row.id, { folder });
  return { ...row, journalDate: null };
}
/** Written by somebody else's hand, a title still has to be one nothing else has. */
export async function freeName(want: string): Promise<string> {
  const { data } = await db.from("Note").select("title").eq("userId", DEFAULT_USER_ID).limit(MOST);
  return freeTitle((data ?? []) as { title: string }[], cleanTitle(want) || "Untitled");
}

export async function noteBy(id: string): Promise<NoteRow | null> {
  const { data, error } = await db.from("Note").select("id, kind, title, content, updatedAt, journalDate").eq("id", id).eq("userId", DEFAULT_USER_ID).maybeSingle();
  if (error) throw new Error(error.message);
  return data as NoteRow | null;
}

/**
 * A note as one device now has it.
 *
 * `from` is the stamp of what that device started with. If the note is still
 * that, this is the whole of it. If something else has changed it meanwhile,
 * the two are put together, which needs what it started with in full: without
 * it the answer is "base", and it is sent again with that.
 */
export async function saveNote(id: string, mine: Doc, from?: string, base?: Doc | null): Promise<"gone" | "base" | { content: Doc; joined: boolean }> {
  for (let go = 0; go < 4; go++) {
    const n = await noteBy(id);
    if (!n) return "gone";
    const now = stamp(n.content), same = now === stamp(mine);
    if (same) return { content: mine, joined: false };
    const clean = now === (from ?? (base !== undefined ? stamp(base) : now));
    if (!clean && base === undefined) return "base";
    const content = clean ? mine : mergeDocs(base, mine, n.content);
    const { data, error } = await db.from("Note").update({ content, updatedAt: new Date().toISOString() }).eq("id", id).eq("userId", DEFAULT_USER_ID).eq("updatedAt", n.updatedAt).select("id");
    if (error) throw new Error(error.message);
    // Nothing matched: somebody saved between the reading and the writing.
    if (data?.length) return { content, joined: !clean };
  }
  throw new Error("Something else kept changing that note. Try again.");
}

/** Today's own note, made the first time it is asked for. */
export async function todayNote(today = journalDay(), id: string = crypto.randomUUID()): Promise<NoteRow> {
  await ensureDefaultUser();
  const read = () => db.from("Note").select("id, kind, title, content, updatedAt, journalDate").eq("userId", DEFAULT_USER_ID).eq("kind", "journal").eq("journalDate", today.toISOString()).order("createdAt").limit(1).maybeSingle();
  const { data, error } = await read();
  if (error) throw new Error(error.message);
  if (data) return data as NoteRow;
  const row = { id, userId: DEFAULT_USER_ID, kind: "journal", title: today.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }), content: { type: "doc", content: [] } as Doc, journalDate: today.toISOString(), updatedAt: new Date().toISOString() };
  const made = await db.from("Note").insert(row);
  if (made.error) throw new Error(made.error.message);
  return row;
}
/** Put at the end of today. With `once`, not if today already says exactly that. */
export async function addToToday(md: string, once = false, today = journalDay(), id?: string): Promise<NoteRow> {
  const n = await todayNote(today, id);
  if (once && docToMd(n.content).includes(docToMd(mdToDoc(md)).trim())) return n;
  const had = n.content?.content ?? [], content: Doc = { type: "doc", content: [...had.filter((b, i) => i < had.length - 1 || b.type !== "paragraph" || b.content?.length), ...mdToDoc(md).content!] }, updatedAt = new Date().toISOString();
  const { error } = await db.from("Note").update({ content, updatedAt }).eq("id", n.id).eq("userId", DEFAULT_USER_ID);
  if (error) throw new Error(error.message);
  return { ...n, content, updatedAt };
}

/** A new name, and every link to the old one with it. Says which others changed. */
export async function rename(id: string, want: string): Promise<{ title: string; changed: string[] }> {
  const title = cleanTitle(want) || "Untitled", { data: notes, error } = await readNotes();
  if (error) throw new Error(error.message);
  const rows = notes as NoteRow[], me = rows.find((n) => n.id === id);
  if (!me) throw new Error("There is no such note.");
  const named = await db.from("Note").update({ title, updatedAt: new Date().toISOString() }).eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (named.error) throw new Error(named.error.message);
  const changed: string[] = [];
  // Another note of the same name still answers to it, so those links stay.
  if (key(me.title) === key(title) || rows.some((n) => n.id !== id && key(n.title) === key(me.title))) return { title, changed };
  for (const n of rows) {
    const r = relink(n.content, me.title, title);
    if (!r.n) continue;
    const { error: bad } = await db.from("Note").update({ content: r.doc }).eq("id", n.id).eq("userId", DEFAULT_USER_ID);
    if (bad) throw new Error(`Renamed, but the link in "${n.title}" was not changed.`);
    changed.push(n.id);
  }
  return { title, changed };
}

/** Joins one note to another where it already names it. */
export async function join(id: string, title: string): Promise<boolean> {
  const { data, error } = await db.from("Note").select("content").eq("id", id).eq("userId", DEFAULT_USER_ID).maybeSingle();
  if (error || !data) throw new Error(error?.message ?? "There is no such note.");
  const r = joinFirst(data.content, title);
  if (!r.done) return false;
  const saved = await db.from("Note").update({ content: r.doc, updatedAt: new Date().toISOString() }).eq("id", id).eq("userId", DEFAULT_USER_ID);
  if (saved.error) throw new Error(saved.error.message);
  return true;
}

/** Files out of another vault. Their folders come with them. */
export async function bringIn(files: { path: string; text: string }[]): Promise<{ added: number; skipped: number }> {
  await ensureDefaultUser();
  const { data, error } = await db.from("Note").select("title").eq("userId", DEFAULT_USER_ID).limit(MOST);
  if (error) throw new Error(error.message);
  const had = (data as { title: string }[]).map((n) => ({ title: n.title })), rows: object[] = [], shelf: object[] = [];
  let skipped = 0;
  for (const f of files) {
    const bits = f.path.split("/"), name = cleanTitle(bits.pop()!.replace(/\.(md|markdown|txt)$/i, ""));
    if (!name || !f.text.trim() || had.some((h) => key(h.title) === key(name))) { skipped++; continue; }
    const id = crypto.randomUUID(), folder = cleanFolder(bits.join("/"));
    had.push({ title: name });
    rows.push({ id, userId: DEFAULT_USER_ID, kind: "doc", title: name, content: mdToDoc(f.text.slice(0, 400_000)), updatedAt: new Date().toISOString() });
    if (folder) shelf.push({ id: `brain-shelf-${id}`, userId: DEFAULT_USER_ID, type: SHELF, payload: { item: id, folder } });
  }
  if (rows.length) { const r = await db.from("Note").insert(rows); if (r.error) throw new Error(r.error.message); }
  if (shelf.length) { const r = await db.from("Event").insert(shelf); if (r.error) throw new Error(`The notes came in, but not their folders: ${r.error.message}`); }
  return { added: rows.length, skipped };
}
export async function everyNote(): Promise<{ notes: NoteRow[]; shelf: Shelf }> {
  const [n, shelf] = await Promise.all([readNotes(), readShelf()]);
  if (n.error) throw new Error(n.error.message);
  return { notes: n.data as NoteRow[], shelf };
}
