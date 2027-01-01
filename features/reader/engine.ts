"use client";

import * as pdf from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

/** PDF.js, in a worker of its own. The same version the server reads with. */
export type Doc = PDFDocumentProxy; export type Page = PDFPageProxy;
const CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdf.version}`;
let port: Worker | null = null;
function ready() {
  if (port) return;
  port = new Worker(new URL("./pdf.worker.ts", import.meta.url));
  port.onerror = () => { port = null; pdf.GlobalWorkerOptions.workerPort = null; };
  pdf.GlobalWorkerOptions.workerPort = port;
}
/** Fetched ahead, so a book on this device opens without a line. */
export const warm = () => ready();

export async function openPdf(data: ArrayBuffer, password?: string): Promise<Doc> {
  ready();
  try { return await pdf.getDocument({ data, password, cMapUrl: `${CDN}/cmaps/`, cMapPacked: true, standardFontDataUrl: `${CDN}/standard_fonts/`, wasmUrl: `${CDN}/wasm/`, isEvalSupported: false }).promise; }
  catch (e) {
    const n = (e as Error).name;
    if (n === "PasswordException") throw Object.assign(new Error(password ? "That is not the password." : "This PDF is locked. What is its password?"), { locked: true });
    throw new Error(n === "InvalidPDFException" ? "This file is damaged, or not a PDF." : "This PDF could not be opened.");
  }
}
export const textOf = async (p: Page): Promise<string> => (await p.getTextContent()).items.map((i) => ("str" in i ? i.str + (i.hasEOL ? "\n" : "") : "")).join("");

/** One page on its canvas, with the words laid over it so they can be picked. */
export async function draw(p: Page, scale: number, canvas: HTMLCanvasElement, words: HTMLDivElement, stop: AbortSignal): Promise<void> {
  const view = p.getViewport({ scale });
  // Sharp on a good screen, and never more pixels than a phone will give one canvas.
  const dense = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(14_000_000 / (view.width * view.height)));
  canvas.width = Math.floor(view.width * dense); canvas.height = Math.floor(view.height * dense);
  const job = p.render({ canvas, viewport: p.getViewport({ scale: scale * dense }) }); stop.addEventListener("abort", () => job.cancel());
  try { await job.promise; } catch (e) { if ((e as Error).name === "RenderingCancelledException") return; throw e; }
  if (stop.aborted) return;
  words.replaceChildren(); words.style.setProperty("--total-scale-factor", String(scale));
  const layer = new pdf.TextLayer({ textContentSource: p.streamTextContent(), container: words, viewport: view }); stop.addEventListener("abort", () => layer.cancel());
  await layer.render().catch(() => undefined);
  // The app sets one typeface on everything. These have to stay as wide as the words under them.
  words.querySelectorAll("span").forEach((s) => s.style.fontFamily && s.style.setProperty("font-family", s.style.fontFamily, "important"));
}
export interface Line { title: string; depth: number; dest: unknown }
export async function contents(d: Doc): Promise<Line[]> {
  const out: Line[] = [], walk = (l: Awaited<ReturnType<Doc["getOutline"]>>, depth: number) => { for (const i of l ?? []) { if (out.length > 1500) return; out.push({ title: i.title, depth, dest: i.dest }); if (depth < 3) walk(i.items, depth + 1); } };
  walk(await d.getOutline().catch(() => null as never), 0); return out;
}
export async function pageOf(d: Doc, dest: unknown): Promise<number | null> {
  try { const x = typeof dest === "string" ? await d.getDestination(dest) : (dest as unknown[]), r = x?.[0]; return typeof r === "number" ? r + 1 : r ? (await d.getPageIndex(r as never)) + 1 : null; } catch { return null; }
}
