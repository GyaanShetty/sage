"use client";

import { MOST_BYTES, nameOf, type Book } from "@/core/reader";

/** The PDFs themselves: to storage and back, and on this device once opened. */
const HERE = "sage-books", FEW = 12, at = (id: string) => `/reader-file/${id}`;
export const tell = async <T = null>(b: Record<string, unknown>): Promise<{ ok: boolean; data?: T; error?: string }> =>
  fetch("/api/reader", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ ok: false, error: navigator.onLine ? "Nothing answered. Try it once more." : "That needs a connection." }));

async function keep(id: string, bytes: ArrayBuffer) {
  try {
    const c = await caches.open(HERE); await c.delete(at(id)); await c.put(at(id), new Response(bytes.slice(0), { headers: { "content-type": "application/pdf" } }));
    for (const k of (await c.keys()).slice(0, -FEW)) await c.delete(k);
  } catch { /* no room, or a private window: it opens from storage instead */ }
}
export const isHere = async (): Promise<Set<string>> => { try { return new Set((await (await caches.open(HERE)).keys()).map((k) => k.url.split("/").pop()!)); } catch { return new Set(); } };
export const letGo = async (id: string) => { try { await (await caches.open(HERE)).delete(at(id)); } catch { /* wasn't here */ } };

export async function bytesOf(id: string, got: (share: number) => void): Promise<ArrayBuffer> {
  const had = await caches.open(HERE).then((c) => c.match(at(id))).catch(() => undefined);
  if (had) return had.arrayBuffer();
  const j = await tell<{ url: string }>({ op: "file", id });
  if (!j.ok) throw new Error(navigator.onLine ? j.error : "This one has not been opened on this device yet, so it needs a connection.");
  const r = await fetch(j.data!.url);
  if (!r.ok || !r.body) throw new Error("The file did not come. Try it once more.");
  const all = Number(r.headers.get("content-length")) || 0, parts: Uint8Array[] = []; let n = 0;
  for (const read = r.body.getReader(); ;) { const { done, value } = await read.read(); if (done) break; parts.push(value); n += value.length; if (all) got(n / all); }
  const out = new Uint8Array(n); let i = 0; for (const p of parts) { out.set(p, i); i += p.length; }
  await keep(id, out.buffer); return out.buffer;
}

/** A PDF from this device into the library. `said` is told how it is going. */
export async function addFile(file: Blob, title: string, said: (s: string) => void): Promise<Book> {
  if (file.size > MOST_BYTES) throw new Error(`That file is ${Math.ceil(file.size / 1_048_576)} MB. It can be up to 50 MB.`);
  const bytes = await file.arrayBuffer();
  if (!new TextDecoder("latin1").decode(bytes.slice(0, 1024)).includes("%PDF-")) throw new Error("That is not a PDF.");
  said("Looking at it");
  const { openPdf } = await import("./engine"), doc = await openPdf(bytes.slice(0)), pages = doc.numPages;
  const own = ((await doc.getMetadata().catch(() => null))?.info as { Title?: string } | undefined)?.Title?.trim(); void doc.loadingTask.destroy();
  const r = await tell<{ path: string; url: string }>({ op: "room", size: file.size });
  if (!r.ok) throw new Error(r.error);
  await new Promise<void>((ok, bad) => {
    // fetch can't say how much of an upload has gone.
    const x = new XMLHttpRequest(); x.open("PUT", r.data!.url); x.setRequestHeader("content-type", "application/pdf");
    x.upload.onprogress = (e) => { if (e.lengthComputable) said(`Sending it, ${Math.round((e.loaded / e.total) * 100)}%`); };
    x.onload = () => (x.status < 300 ? ok() : bad(new Error("Storage would not take it. Try it once more."))); x.onerror = () => bad(new Error("The connection broke. Try it once more.")); x.send(new Blob([bytes], { type: "application/pdf" }));
  });
  // Names like "Microsoft Word - final2.docx" say less than the file's own.
  const name = own && own.length > 5 && !/^(microsoft|untitled|document|slide|powerpoint)|\.(docx?|pptx?|tex|dvi|indd|qxd)$/i.test(own) ? own : nameOf(title);
  const b = await tell<Book>({ op: "add", title: name, path: r.data!.path, size: file.size, pages });
  if (!b.ok) throw new Error(b.error);
  await keep(b.data!.id, bytes); return b.data!;
}
