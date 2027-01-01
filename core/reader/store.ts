import { mdToDoc } from "@/core/brain/md";
import { addNote, freeName, noteBy, saveNote } from "@/core/brain/store";
import { stamp } from "@/core/offline/merge";
import { db, DEFAULT_USER_ID } from "@/infrastructure/db/supabase";
import { MOST_BYTES, passageMd, placeOf, type Book, type Mark, type Shelf } from "./index";

/** Books and marks are rows of their own. The PDF itself is in storage, and never passes through a function. */
const BUCKET = "books", BOOK = "reader.book", MARK = "reader.mark";
const utc = (t: string) => (/Z|[+-]\d\d:?\d\d$/.test(t) ? t : `${t}Z`);
const asBook = (r: { id: string; payload: unknown; createdAt: string }): Book => ({ ...(r.payload as Omit<Book, "id" | "at">), id: r.id, at: utc(r.createdAt) });
const asMark = (r: { id: string; payload: unknown; createdAt: string }): Mark => ({ ...(r.payload as Omit<Mark, "id" | "at">), id: r.id, at: utc(r.createdAt) });
const must = (e: { message: string } | null) => { if (e) throw new Error(e.message); };

export async function shelf(): Promise<Shelf[]> {
  const [b, m] = await Promise.all([
    db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", BOOK).order("createdAt", { ascending: false }).limit(500),
    db.from("Event").select("book:payload->>book").eq("userId", DEFAULT_USER_ID).eq("type", MARK).limit(5000),
  ]);
  must(b.error); must(m.error);
  const n = new Map<string, number>(); for (const r of (m.data ?? []) as { book: string }[]) n.set(r.book, (n.get(r.book) ?? 0) + 1);
  return (b.data ?? []).map((r) => ({ ...asBook(r), marks: n.get(r.id) ?? 0 })).sort((x, y) => y.read.localeCompare(x.read));
}
export async function bookBy(id: string): Promise<Book | null> {
  const { data, error } = await db.from("Event").select("id, payload, createdAt").eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", BOOK).maybeSingle();
  must(error); return data ? asBook(data) : null;
}
export async function marksOf(book: string): Promise<Mark[]> {
  const { data, error } = await db.from("Event").select("id, payload, createdAt").eq("userId", DEFAULT_USER_ID).eq("type", MARK).eq("payload->>book", book).limit(2000);
  must(error); return (data ?? []).map(asMark).sort((a, b) => a.page - b.page || (a.strips[0]?.[1] ?? 0) - (b.strips[0]?.[1] ?? 0));
}

/** Somewhere the browser can put the file by itself. */
export async function room(size: number): Promise<{ path: string; url: string }> {
  if (size > MOST_BYTES) throw new Error(`That file is ${Math.ceil(size / 1_048_576)} MB. Storage takes up to 50 MB in one file.`);
  const { data: had } = await db.storage.getBucket(BUCKET);
  if (!had) { const { error } = await db.storage.createBucket(BUCKET, { public: false, fileSizeLimit: MOST_BYTES }); if (error && !/already exists/i.test(error.message)) throw new Error(`Storage is not ready: ${error.message}`); }
  const path = `${crypto.randomUUID()}.pdf`, { data, error } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw new Error(error?.message ?? "Storage did not answer.");
  return { path, url: data.signedUrl };
}
export async function addBook(b: { title: string; path: string; size: number; pages: number }): Promise<Book> {
  // Only what was put there through `room`, so a row can't point at somebody else's file.
  if (!/^[\da-f-]{36}\.pdf$/.test(b.path)) throw new Error("That is not where a book goes.");
  const now = new Date().toISOString(), payload = { ...b, page: 1, read: now }, id = crypto.randomUUID();
  const { error } = await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: BOOK, payload });
  must(error); return { id, ...payload, at: now };
}
export async function fileUrl(id: string): Promise<string | null> {
  const b = await bookBy(id); if (!b) return null;
  const { data, error } = await db.storage.from(BUCKET).createSignedUrl(b.path, 600);
  must(error); return data?.signedUrl ?? null;
}
export async function setBook(id: string, by: Partial<Pick<Book, "title" | "page" | "read" | "note">>): Promise<boolean> {
  const b = await bookBy(id); if (!b) return false;
  const { id: _, at: __, ...had } = b;
  const { error } = await db.from("Event").update({ payload: { ...had, ...by } }).eq("id", id).eq("userId", DEFAULT_USER_ID).eq("type", BOOK);
  must(error); return true;
}
export async function dropBook(id: string): Promise<boolean> {
  const b = await bookBy(id); if (!b) return false;
  const { error } = await db.storage.from(BUCKET).remove([b.path]); must(error);
  must((await db.from("Event").delete().eq("userId", DEFAULT_USER_ID).eq("type", MARK).eq("payload->>book", id)).error);
  must((await db.from("Event").delete().eq("userId", DEFAULT_USER_ID).eq("type", BOOK).eq("id", id)).error);
  return true;
}
export async function addMark(m: Omit<Mark, "at">): Promise<void> {
  const { id, ...payload } = m, { error } = await db.from("Event").insert({ id, userId: DEFAULT_USER_ID, type: MARK, payload });
  // Sent twice, it is still one mark.
  if (error && error.code !== "23505") must(error);
}
export async function dropMark(id: string): Promise<void> { must((await db.from("Event").delete().eq("userId", DEFAULT_USER_ID).eq("type", MARK).eq("id", id)).error); }

/** Into the book's own note, which is made the first time. */
export async function toNote(id: string, page: number, text: string, own: string, mark?: string): Promise<{ id: string; title: string }> {
  const b = await bookBy(id); if (!b) throw new Error("That book is not here any more.");
  const more = mdToDoc(passageMd(text, page, placeOf(id, page, mark), own)), had = b.note ? await noteBy(b.note) : null;
  if (had) { await saveNote(had.id, { type: "doc", content: [...(had.content?.content ?? []), ...(more.content ?? [])] }, stamp(had.content), had.content); return { id: had.id, title: had.title }; }
  const n = await addNote(await freeName(b.title), more, "Reading"); await setBook(id, { note: n.id });
  return { id: n.id, title: n.title };
}
