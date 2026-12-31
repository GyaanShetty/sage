import { fromName, readTags } from "@/core/sound/tags";

/** His own files, kept in this browser and nowhere else. */
export interface Song { id: string; title: string; artist: string; album: string; size: number; at: number }
interface Row extends Song { file: Blob; cover?: Blob }

const open = () => new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("sage-music", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("songs", { keyPath: "id" }); };
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const run = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await open();
  try { return await new Promise<T>((ok, no) => { const t = db.transaction("songs", mode), r = f(t.objectStore("songs")); t.oncomplete = () => ok(r.result); t.onerror = t.onabort = () => no(t.error ?? r.error); }); } finally { db.close(); }
};
const thin = ({ id, title, artist, album, size, at }: Row): Song => ({ id, title, artist, album, size, at });

export const listSongs = async (): Promise<Song[]> => (await run<Row[]>("readonly", (s) => s.getAll())).map(thin).sort((a, b) => a.at - b.at);
export const readSong = (id: string): Promise<Row | undefined> => run<Row | undefined>("readonly", (s) => s.get(id));
export const dropSong = (id: string): Promise<undefined> => run("readwrite", (s) => s.delete(id));

const SOUND = /\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i;
export async function addSongs(files: File[], each: (s: Song) => void): Promise<string | null> {
  const good = files.filter((f) => f.type.startsWith("audio/") || SOUND.test(f.name)); let i = 0;
  for (const f of good) {
    const t = readTags(new Uint8Array(await f.slice(0, 1_500_000).arrayBuffer())), n = fromName(f.name);
    const row: Row = { id: crypto.randomUUID(), title: t.title ?? n.title, artist: t.artist ?? n.artist, album: t.album ?? "", size: f.size, at: Date.now() + i++, file: f, ...(t.cover ? { cover: new Blob([t.cover.data as Uint8Array<ArrayBuffer>], { type: t.cover.type }) } : {}) };
    try { await run("readwrite", (s) => s.put(row)); } catch { return `This browser is out of room. ${f.name} was not kept.`; }
    each(thin(row));
  }
  // Otherwise a phone short of space clears them without a word.
  if (good.length) void navigator.storage?.persist?.().catch(() => false);
  const odd = files.length - good.length;
  return odd ? `${odd === 1 ? "One file wasn't a song" : `${odd} files weren't songs`} and ${odd === 1 ? "was" : "were"} left out.` : null;
}
