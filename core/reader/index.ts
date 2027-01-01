/** A PDF kept in SAGE, and what has been marked in it. */
export interface Book { id: string; title: string; path: string; size: number; pages: number; /** Where it was left. */ page: number; at: string; read: string; /** The note its passages go into. */ note?: string }
/** A strip of a page, in shares of its width and height, so it fits at any size. */
export type Strip = [x: number, y: number, w: number, h: number];
export interface Mark { id: string; book: string; page: number; strips: Strip[]; text: string; at: string }
export interface Shelf extends Book { marks: number }

export const MOST_BYTES = 50 * 1024 * 1024;
export const placeOf = (book: string, page?: number, mark?: string) => `/reader?id=${book}${page ? `&p=${page}` : ""}${mark ? `&h=${mark}` : ""}`;
export const nameOf = (file: string) => file.replace(/\.pdf$/i, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120) || "Untitled";

/** The little boxes a browser gives for picked words, as one strip a line. */
export function strips(boxes: { left: number; top: number; width: number; height: number }[], page: { left: number; top: number; width: number; height: number }): Strip[] {
  const r = (n: number) => Math.round(n * 1e4) / 1e4, out: [number, number, number, number][] = [];
  const all = boxes.map((b) => ({ l: Math.max(b.left, page.left), t: Math.max(b.top, page.top), r: Math.min(b.left + b.width, page.left + page.width), b: Math.min(b.top + b.height, page.top + page.height) }))
    .filter((b) => b.r - b.l > 1 && b.b - b.t > 1 && !(b.r - b.l > page.width * 0.98 && b.b - b.t > page.height * 0.5)).sort((a, b) => a.t - b.t || a.l - b.l);
  for (const b of all) {
    // On the same line, and near enough to be the same column of it.
    const on = out.find((o) => { const over = Math.min(o[3], b.b) - Math.max(o[1], b.t), h = Math.min(o[3] - o[1], b.b - b.t); return over > h * 0.5 && b.l - o[2] < h * 2.5 && o[0] - b.r < h * 2.5; });
    if (on) { on[0] = Math.min(on[0], b.l); on[1] = Math.min(on[1], b.t); on[2] = Math.max(on[2], b.r); on[3] = Math.max(on[3], b.b); } else out.push([b.l, b.t, b.r, b.b]);
  }
  return out.slice(0, 120).map(([l, t, x, y]) => [r((l - page.left) / page.width), r((t - page.top) / page.height), r((x - l) / page.width), r((y - t) / page.height)]);
}

/** Words picked off a page read as a sentence again: lines joined, and words that were cut at the edge put together. */
export const flow = (t: string): string => t.replace(/\u00ad/g, "").replace(/(\p{L})-\s*\n\s*(\p{Ll})/gu, "$1$2").replace(/\s*\n\s*/g, " ").replace(/[ \t\u00a0]+/g, " ").trim();

export interface Hit { page: number; said: string; at: number }
/** Where some words are, page by page. Case, accents and how the spaces fell don't matter. */
export function seekIn(pages: string[], q: string, most = 200): Hit[] {
  const want = plain(q).trim(); if (want.length < 2) return [];
  const out: Hit[] = [];
  pages.forEach((text, i) => {
    const t = plain(text);
    for (let at = t.indexOf(want); at >= 0 && out.length < most; at = t.indexOf(want, at + want.length)) {
      const from = Math.max(0, at - 40), to = Math.min(t.length, at + want.length + 60);
      // Same length letter for letter, so the words shown are the page's own.
      out.push({ page: i + 1, at, said: `${from ? "…" : ""}${squeeze(text).slice(from, to).trim()}${to < t.length ? "…" : ""}` });
    }
  });
  return out;
}
const squeeze = (t: string) => t.replace(/\s+/g, " ");
const plain = (t: string) => Array.from(squeeze(t), (c) => { const d = c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase(); return d.length === c.length ? d : c.toLowerCase().length === c.length ? c.toLowerCase() : c; }).join("");

/** A passage as it goes into the book's note, with the way back to it. */
export const passageMd = (text: string, page: number, link: string, own = ""): string => `> ${text.replace(/\n/g, " ")}\n\n${own.trim() ? `${own.trim()}\n\n` : ""}[Page ${page}](${link})`;
