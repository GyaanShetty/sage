"use client";

import { create } from "zustand";
import { paragraphs, WHOLE, type Look, type Pixels, type Quad, type Word } from "@/core/scan";
import type { Leaf } from "@/core/scan/pdf";

/** The pages being scanned. They outlive a change of page, and nothing leaves the device unless it is asked to. */
export interface Sheet { id: string; from: ImageBitmap; quad: Quad; look: Look; turn: number; /** The flat page. */ out: Blob | null; url: string; width: number; height: number; words: Word[]; text: string; sure: number | null; state: "finding" | "ready" | "reading" | "read" | "failed"; found: boolean; said: string }
interface S { sheets: Sheet[]; on: string; lang: string; got: number | null }
export const useScan = create<S>(() => ({ sheets: [], on: "", lang: "eng", got: null }));
const set = useScan.setState, get = useScan.getState;
export const change = (id: string, by: Partial<Sheet>) => set((s) => ({ sheets: s.sheets.map((x) => (x.id === id ? { ...x, ...by } : x)) }));

let worker: Worker | null = null, n = 0; const waits = new Map<number, (r: { ok: boolean; quad?: Quad | null; image?: Pixels; error?: string }) => void>();
function ask(m: Record<string, unknown>, give: Transferable[] = []): Promise<{ ok: boolean; quad?: Quad | null; image?: Pixels; error?: string }> {
  if (!worker) { worker = new Worker(new URL("./scan.worker.ts", import.meta.url)); worker.onmessage = (e) => { waits.get(e.data.id)?.(e.data); waits.delete(e.data.id); }; worker.onerror = () => { waits.forEach((f) => f({ ok: false, error: "The scanner stopped." })); waits.clear(); worker?.terminate(); worker = null; }; }
  return new Promise((ok) => { const id = ++n; waits.set(id, ok); worker!.postMessage({ id, ...m }, give); });
}
function pixels(b: ImageBitmap, most: number): Pixels {
  const by = Math.min(1, most / Math.max(b.width, b.height)), c = new OffscreenCanvas(Math.max(1, Math.round(b.width * by)), Math.max(1, Math.round(b.height * by))), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(b, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height); return { data: d.data, width: d.width, height: d.height };
}
const jpeg = (p: Pixels, good = 0.86) => { const c = new OffscreenCanvas(p.width, p.height); c.getContext("2d")!.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0); return c.convertToBlob({ type: "image/jpeg", quality: good }); };

const runs = new Map<string, number>();
/** Flat again, after a corner, a turn or a look was changed. Only the last one asked for counts. */
export async function press(id: string): Promise<void> {
  const s = get().sheets.find((x) => x.id === id); if (!s) return;
  const run = (runs.get(id) ?? 0) + 1; runs.set(id, run);
  const image = pixels(s.from, 2600), r = await ask({ op: "flat", image, quad: s.quad, look: s.look, turn: s.turn }, [image.data.buffer as ArrayBuffer]);
  if (runs.get(id) !== run || !get().sheets.some((x) => x.id === id)) return;
  if (!r.ok || !r.image) return change(id, { state: "failed", said: "This page could not be straightened." });
  const out = await jpeg(r.image); if (runs.get(id) !== run) return;
  const was = get().sheets.find((x) => x.id === id); if (!was) return; if (was.url) URL.revokeObjectURL(was.url);
  change(id, { out, url: URL.createObjectURL(out), width: r.image.width, height: r.image.height, words: [], state: "ready", sure: null });
}
export async function add(files: Iterable<File>): Promise<string> {
  let bad = "";
  for (const f of files) {
    const from = await createImageBitmap(f).catch(() => null);
    if (!from) { bad = `${f.name || "That picture"} is in a format this browser can't open.`; continue; }
    const id = crypto.randomUUID();
    set((s) => ({ on: id, sheets: [...s.sheets, { id, from, quad: WHOLE, look: "clean", turn: 0, out: null, url: "", width: from.width, height: from.height, words: [], text: "", sure: null, state: "finding", found: false, said: "" }] }));
    const small = pixels(from, 640), r = await ask({ op: "find", image: small }, [small.data.buffer as ArrayBuffer]);
    change(id, r.ok && r.quad ? { quad: r.quad, found: true } : { quad: [[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]], found: false, said: r.ok ? "The edges were not clear. Drag the corners to the page." : "The edge finder did not load. Drag the corners to the page." });
    await press(id);
  }
  return bad;
}
export function drop(id: string): void { const s = get().sheets.find((x) => x.id === id); if (!s) return; s.from.close(); if (s.url) URL.revokeObjectURL(s.url); set((x) => { const i = x.sheets.findIndex((y) => y.id === id), sheets = x.sheets.filter((y) => y.id !== id); return { sheets, on: x.on === id ? sheets[Math.min(i, sheets.length - 1)]?.id ?? "" : x.on }; }); }
export const clear = () => { for (const s of [...get().sheets]) drop(s.id); };
export const move = (id: string, by: -1 | 1) => set((s) => { const i = s.sheets.findIndex((x) => x.id === id), j = i + by; if (i < 0 || j < 0 || j >= s.sheets.length) return s; const sheets = [...s.sheets]; [sheets[i], sheets[j]] = [sheets[j], sheets[i]]; return { sheets }; });

const NPM = "https://cdn.jsdelivr.net/npm";
let reader: { lang: string; w: Promise<import("tesseract.js").Worker> } | null = null;
async function tess(lang: string) {
  if (reader?.lang === lang) return reader.w;
  void reader?.w.then((w) => w.terminate()).catch(() => undefined);
  const w = (async () => {
    const { createWorker } = await import("tesseract.js");
    return createWorker(lang, 1, { workerPath: `${NPM}/tesseract.js@7.0.0/dist/worker.min.js`, corePath: `${NPM}/tesseract.js-core@7.0.0`, logger: (m: { status: string; progress: number }) => { if (m.status === "recognizing text") set({ got: m.progress }); } });
  })();
  reader = { lang, w }; w.catch(() => { reader = null; }); return w;
}
/** The words on a page, read here. */
export async function read(id: string): Promise<void> {
  const s = get().sheets.find((x) => x.id === id); if (!s?.out) return;
  change(id, { state: "reading", said: "" }); set({ got: null });
  try {
    const w = await tess(get().lang), { data } = await w.recognize(s.out, {}, { text: true, blocks: true });
    const words = (data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words))).filter((x) => x.text.trim() && x.confidence > 30).map((x) => ({ text: x.text, x: x.bbox.x0 / s.width, y: x.bbox.y0 / s.height, w: (x.bbox.x1 - x.bbox.x0) / s.width, h: (x.bbox.y1 - x.bbox.y0) / s.height }));
    const text = paragraphs((data.blocks ?? []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines)).map((l) => ({ text: l.text, y: l.bbox.y0, h: l.bbox.y1 - l.bbox.y0 }))); change(id, { state: "read", words, text, sure: text ? Math.round(data.confidence) : 0 });
  } catch { change(id, { state: "ready", said: navigator.onLine ? "The reader did not load. Try it once more." : "The reader has not been fetched on this device yet, so the first time needs a connection." }); }
  set({ got: null });
}
export const leaves = async (sheets: Sheet[]): Promise<Leaf[]> => Promise.all(sheets.filter((s) => s.out).map(async (s) => ({ jpeg: new Uint8Array(await s.out!.arrayBuffer()), width: s.width, height: s.height, words: s.words })));
