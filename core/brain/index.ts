import { docText } from "@/lib/doc-text";
import type { BoardDoc } from "@/core/board/types";
import type { Doc } from "./md";

/**
 * Notes and boards as one web.
 *
 * Writing [[a title]] in a note joins it to the note of that title, whether or
 * not that note has been written yet. Nothing about the joins is stored: they
 * are read out of the words, so they can never disagree with them.
 */
export interface Entry {
  id: string; what: "note" | "day" | "board"; title: string; at: string;
  /** YYYY-MM-DD, for a day's own note. */ day?: string;
  folder: string; pinned: boolean;
  text: string;
  /** Titles pointed at, as written. */ links: string[];
  tags: string[];
  /** For a board: ids of the notes lying on it. */ holds: string[];
  /** Boxes ticked, and boxes. */ boxes: [number, number];
}
export type Shelf = Record<string, { folder?: string; pinned?: boolean }>;

export const key = (title: string) => title.trim().toLowerCase().replace(/\s+/g, " ");
/** What a title may not hold, or nothing could link to it. */
export const cleanTitle = (t: string) => t.replace(/[[\]|#\n\r]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 120);
export const cleanFolder = (f: string) => f.split("/").map((p) => p.replace(/[[\]|#\\]+/g, " ").replace(/\s+/g, " ").trim()).filter((p) => p && p !== "." && p !== "..").slice(0, 4).join("/").slice(0, 120);

export const LINK = /\[\[([^[\]\n|#]+)(#[^[\]\n|]*)?(?:\|([^[\]\n]+))?\]\]/g;
export const TAG = /(?<![\w/#&[])#([\p{L}\d_/-]*\p{L}[\p{L}\d_/-]*)/gu;
const once = <T,>(a: T[], by: (x: T) => string) => { const had = new Set<string>(); return a.filter((x) => { const k = by(x); return !had.has(k) && !!had.add(k); }); };
export const linksIn = (text: string) => once([...text.matchAll(LINK)].map((m) => m[1].trim()).filter(Boolean), key);
export const tagsIn = (text: string) => once([...text.replace(LINK, " ").replace(/https?:\/\/\S+/g, " ").matchAll(TAG)].map((m) => m[1].toLowerCase().replace(/^[/-]+|[/-]+$/g, "")).filter(Boolean), (t) => t);

/** The same document with its code taken out: a `#include` is not a tag. */
function prose(n: Doc): Doc | null {
  if (n.type === "codeBlock" || n.marks?.some((m) => m.type === "code")) return null;
  return n.content ? { ...n, content: n.content.map(prose).filter((c) => c !== null) } : n;
}
function countBoxes(n: Doc, c: [number, number] = [0, 0]): [number, number] {
  if (n.type === "taskItem") { c[1]++; if (n.attrs?.checked) c[0]++; }
  n.content?.forEach((x) => countBoxes(x, c));
  return c;
}

export function noteEntry(n: { id: string; title: string; kind: string; content: unknown; updatedAt: string; journalDate?: string | null }, shelf: Shelf = {}): Entry {
  const doc = (n.content ?? {}) as Doc, text = docText(doc), said = docText(prose(doc) ?? {}), at = /Z|[+-]\d\d:?\d\d$/.test(n.updatedAt) ? n.updatedAt : `${n.updatedAt}Z`;
  return {
    id: n.id, what: n.kind === "journal" ? "day" : "note", title: n.title || "Untitled", at, ...(n.journalDate ? { day: n.journalDate.slice(0, 10) } : {}),
    folder: shelf[n.id]?.folder ?? "", pinned: !!shelf[n.id]?.pinned, text, links: linksIn(said), tags: tagsIn(said), holds: [], boxes: countBoxes(doc),
  };
}
export function boardEntry(b: BoardDoc, shelf: Shelf = {}): Entry {
  const text = b.nodes.map((n) => n.text ?? "").filter(Boolean).join("\n");
  return {
    id: b.id, what: "board", title: b.title, at: b.updatedAt, folder: shelf[b.id]?.folder ?? "", pinned: !!shelf[b.id]?.pinned,
    text, links: linksIn(text), tags: tagsIn(text), holds: [...new Set(b.nodes.map((n) => n.note).filter((x): x is string => !!x))], boxes: [0, 0],
  };
}

/** Which entry a title means. The one worked on last wins a shared name, and a day gives way to a note. */
export function titles(all: Entry[]): Map<string, Entry> {
  const m = new Map<string, Entry>(), rank = (e: Entry) => `${e.what === "day" ? 0 : 1}${e.at}`;
  for (const e of all) { const k = key(e.title), had = m.get(k); if (!had || rank(e) > rank(had)) m.set(k, e); }
  return m;
}

export interface Ref { from: Entry; said: string }
const round = (text: string, at: number, len: number) => {
  const a = Math.max(text.lastIndexOf("\n", at) + 1, at - 90), e = text.indexOf("\n", at + len), b = Math.min(e < 0 ? text.length : e, at + len + 110);
  return `${a > 0 && text[a - 1] !== "\n" ? "…" : ""}${text.slice(a, b).trim()}${b < text.length && text[b] !== "\n" ? "…" : ""}`;
};
/** Everything that points at this, and the sentence it does it in. */
export function backlinks(all: Entry[], to: Entry, names = titles(all)): Ref[] {
  const out: Ref[] = [];
  for (const e of all) {
    if (e.id === to.id) continue;
    if (e.holds.includes(to.id)) { out.push({ from: e, said: "" }); continue; }
    if (!e.links.some((l) => names.get(key(l))?.id === to.id)) continue;
    const m = [...e.text.matchAll(LINK)].find((x) => names.get(key(x[1]))?.id === to.id);
    out.push({ from: e, said: m ? round(e.text, m.index, m[0].length) : "" });
  }
  return out.sort((a, b) => b.from.at.localeCompare(a.from.at));
}
/** Where it is named and not joined. */
export function mentions(all: Entry[], to: Entry, most = 12): Ref[] {
  const name = to.title.trim();
  if (name.length < 4 || to.what === "day" || /^untitled/i.test(name)) return [];
  const re = word(name), out: Ref[] = [];
  for (const e of all) {
    if (e.id === to.id || e.what === "board" || e.links.some((l) => key(l) === key(name))) continue;
    const m = re.exec(e.text);
    if (m) out.push({ from: e, said: round(e.text, m.index, m[0].length) });
    if (out.length >= most) break;
  }
  return out;
}

const word = (name: string) => new RegExp(`(?<![\\p{L}\\d_])${name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}(?![\\p{L}\\d_])`, "iu");
/** Notes this one names in passing. */
export function namesIn(all: Entry[], e: Entry, most = 8): Entry[] {
  const had = new Set(e.links.map(key)), said = e.text.replace(LINK, " ");
  return all.filter((o) => o.id !== e.id && o.what === "note" && o.title.length >= 4 && !/^untitled/i.test(o.title) && !had.has(key(o.title)) && word(o.title).test(said)).slice(0, most);
}
/** Turns the first bare mention of a title into a link to it. */
export function joinFirst(doc: unknown, title: string): { doc: Doc; done: boolean } {
  const re = word(title); let done = false;
  const walk = (d: Doc): Doc => {
    if (done || d.type === "codeBlock" || d.marks?.some((m) => m.type === "code")) return d;
    if (typeof d.text === "string") {
      // Blanked rather than cut, so what is found is still where it was.
      const m = re.exec(d.text.replace(LINK, (x) => "\u0000".repeat(x.length)));
      if (!m) return d;
      done = true;
      return { ...d, text: `${d.text.slice(0, m.index)}[[${title}${m[0] === title ? "" : `|${m[0]}`}]]${d.text.slice(m.index + m[0].length)}` };
    }
    return d.content ? { ...d, content: d.content.map(walk) } : d;
  };
  return { doc: walk(doc as Doc), done };
}

export interface Dot { id: string; label: string; what: Entry["what"] | "tag" | "missing"; weight: number }
export interface Web { dots: Dot[]; ties: [number, number][] }
/** The whole of it as dots and lines, or what stands within two steps of one. */
export function webOf(all: Entry[], { tags = true, missing = true, days = true, round: centre }: { tags?: boolean; missing?: boolean; days?: boolean; round?: string } = {}): Web {
  const names = titles(all), dots = new Map<string, Dot>(), ties = new Map<string, [string, string]>();
  const seen = all.filter((e) => days || e.what !== "day"), ids = new Set(seen.map((e) => e.id));
  for (const e of seen) dots.set(e.id, { id: e.id, label: e.title, what: e.what, weight: 0 });
  const tie = (a: string, b: string) => { if (a !== b) ties.set(a < b ? `${a} ${b}` : `${b} ${a}`, [a, b]); };
  for (const e of seen) {
    for (const l of e.links) {
      const to = names.get(key(l));
      if (to) { if (ids.has(to.id)) tie(e.id, to.id); }
      else if (missing) { const id = `?${key(l)}`; if (!dots.has(id)) dots.set(id, { id, label: l, what: "missing", weight: 0 }); tie(e.id, id); }
    }
    for (const h of e.holds) if (ids.has(h)) tie(e.id, h);
    if (tags) for (const t of e.tags) { const id = `#${t}`; if (!dots.has(id)) dots.set(id, { id, label: `#${t}`, what: "tag", weight: 0 }); tie(e.id, id); }
  }
  let keep = [...dots.keys()], lines = [...ties.values()];
  if (centre) {
    const near = new Set([centre]);
    for (let step = 0; step < 2; step++) for (const [a, b] of [...lines].filter(([a, b]) => near.has(a) !== near.has(b) && !(step && [a, b].some((x) => near.has(x) && x.startsWith("#"))))) { near.add(a); near.add(b); if (near.size > 60) break; }
    keep = keep.filter((k) => near.has(k));
  }
  const at = new Map(keep.map((k, i) => [k, i])); lines = lines.filter(([a, b]) => at.has(a) && at.has(b));
  for (const [a, b] of lines) { dots.get(a)!.weight++; dots.get(b)!.weight++; }
  return { dots: keep.map((k) => dots.get(k)!), ties: lines.map(([a, b]) => [at.get(a)!, at.get(b)!]) };
}

const DULL = new Set("a an and are as at be but by can did do does for from had has have how i in into is it its me my of on or our so that the their them then there these they this to was we were what when where which who why will with would you your about tell say said know any all".split(" "));
export const terms = (q: string) => once((q.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter((w) => w.length > 1 && !DULL.has(w)), (w) => w);
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:ies|ing|ed|es|s)$/, "") : w);

/** Matches, best first: a title beats the body, and a rare word beats a common one. */
export function seek(all: Entry[], q: string, most = 30): { e: Entry; said: string; score: number }[] {
  const tag = /^#(\S+)$/.exec(q.trim());
  if (tag) return all.filter((e) => e.tags.some((t) => t === tag[1].toLowerCase() || t.startsWith(`${tag[1].toLowerCase()}/`))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, most).map((e) => ({ e, said: "", score: 1 }));
  const whole = key(q), ws = terms(q).length ? terms(q) : whole ? [whole] : [];
  if (!ws.length) return [];
  const low = all.map((e) => ({ e, t: e.title.toLowerCase(), b: e.text.toLowerCase() })), has = ws.map(stem);
  const rare = has.map((w) => Math.log(1 + all.length / (1 + low.filter((x) => x.t.includes(w) || x.b.includes(w)).length)));
  return low.map(({ e, t, b }) => {
    let score = 0, got = 0;
    has.forEach((w, i) => { const inT = t.includes(w), inB = b.includes(w); if (inT || inB) got++; score += rare[i] * ((inT ? 4 : 0) + (inB ? 1 + Math.min(1, (b.split(w).length - 2) / 6) : 0)); });
    if (t === whole) score += 20; else if (t.startsWith(whole)) score += 8; else if (whole.length > 3 && b.includes(whole)) score += 3;
    const i = has.map((w) => b.indexOf(w)).filter((n) => n >= 0).sort((x, y) => x - y)[0];
    return { e, score: score * (got / has.length), said: i === undefined ? "" : round(e.text, i, 10) };
  }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || b.e.at.localeCompare(a.e.at)).slice(0, most);
}

/** The parts of the notes an answer should be made from. */
export function passages(all: Entry[], q: string, most = 12, room = 1100): { e: Entry; text: string }[] {
  const ws = terms(q).map(stem);
  return seek(all, q, most).map(({ e }) => {
    if (e.text.length <= room) return { e, text: e.text };
    const parts = e.text.split("\n"), score = (s: string) => ws.filter((w) => s.toLowerCase().includes(w)).length;
    const best = parts.map((p, i) => ({ i, s: score(p) })).sort((a, b) => b.s - a.s)[0].i;
    let a = best, b = best, n = parts[best].length;
    while ((a > 0 || b < parts.length - 1) && n < room) { if (b < parts.length - 1) n += parts[++b].length; if (a > 0 && n < room) n += parts[--a].length; }
    return { e, text: parts.slice(a, b + 1).join("\n").slice(0, room * 2) };
  });
}

/** The same document with every link to one title pointing at another. */
export function relink(doc: unknown, from: string, to: string): { doc: Doc; n: number } {
  let n = 0;
  const walk = (d: Doc): Doc => ({
    ...d,
    ...(typeof d.text === "string" ? { text: d.text.replace(LINK, (all, t: string, h = "", a?: string) => { if (key(t) !== key(from)) return all; n++; return `[[${to}${h}${a ? `|${a}` : ""}]]`; }) } : {}),
    ...(d.content ? { content: d.content.map(walk) } : {}),
  });
  const out = walk(doc as Doc);
  return { doc: out, n };
}

/** A name nothing else has. */
export function freeTitle(all: Pick<Entry, "title">[], want: string): string {
  const had = new Set(all.map((e) => key(e.title)));
  if (!had.has(key(want))) return want;
  for (let i = 2; ; i++) if (!had.has(key(`${want} ${i}`))) return `${want} ${i}`;
}

/** Dots pushing apart, lines pulling together, all of it drifting to the middle. */
export function settle(n: number, ties: [number, number][], weight: number[] = []) {
  const x = new Float32Array(n), y = new Float32Array(n), vx = new Float32Array(n), vy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const a = i * 2.39996, r = 16 * Math.sqrt(i + 1); x[i] = Math.cos(a) * r; y[i] = Math.sin(a) * r; }
  const sim = {
    x, y, heat: 1, hold: -1,
    step() {
      const h = sim.heat;
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          const dx = x[i] - x[j], dy = y[i] - y[j], d2 = Math.max(30, dx * dx + dy * dy);
          if (d2 > 160_000) continue;
          const f = (1100 * h) / (d2 * Math.sqrt(d2)) * 8;
          vx[i] += dx * f; vy[i] += dy * f; vx[j] -= dx * f; vy[j] -= dy * f;
        }
        vx[i] -= x[i] * 0.012 * h; vy[i] -= y[i] * 0.012 * h;
      }
      for (const [a, b] of ties) {
        const dx = x[b] - x[a], dy = y[b] - y[a], d = Math.hypot(dx, dy) || 1, f = ((d - 62) / d) * 0.09 * h, k = (weight[a] ?? 1) / ((weight[a] ?? 1) + (weight[b] ?? 1) || 1);
        vx[a] += dx * f * (1 - k) * 2; vy[a] += dy * f * (1 - k) * 2; vx[b] -= dx * f * k * 2; vy[b] -= dy * f * k * 2;
      }
      for (let i = 0; i < n; i++) { if (i === sim.hold) { vx[i] = vy[i] = 0; continue; } vx[i] *= 0.62; vy[i] *= 0.62; const s = Math.hypot(vx[i], vy[i]), c = s > 24 ? 24 / s : 1; x[i] += vx[i] * c; y[i] += vy[i] * c; }
      sim.heat = Math.max(0, h * 0.985 - 0.0008);
    },
  };
  return sim;
}

export const TEMPLATES: { id: string; name: string; title: string; md: string }[] = [
  { id: "blank", name: "Empty", title: "Untitled", md: "" },
  { id: "project", name: "Project", title: "New project", md: "#project\n\n## What done looks like\n\n\n## Next\n\n- [ ] The first step\n\n## Decisions\n\n\n## Related\n" },
  { id: "meeting", name: "Meeting", title: "Meeting", md: "#meeting\n\nWith: \n\n## What was said\n\n- \n\n## Who does what\n\n- [ ] \n" },
  { id: "book", name: "Book", title: "New book", md: "#book\n\nBy: \n\n## In one sentence\n\n\n## Worth keeping\n\n- \n\n## Where I disagree\n" },
  { id: "idea", name: "Idea", title: "New idea", md: "#idea\n\n## The idea\n\n\n## Why it could work\n\n\n## The cheapest test\n\n- [ ] \n" },
  { id: "lecture", name: "Lecture", title: "Lecture", md: "#lecture\n\n## Main points\n\n- \n\n## Did not follow\n\n- \n\n## To practise\n\n- [ ] \n" },
];
