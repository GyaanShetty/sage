import type { BoardNode, Edge, NodeKind, Tone } from "./types";

/**
 * A drawing asked for in words.
 *
 * The words and what joins to what come from the model. Where each thing sits
 * is worked out here, so nothing lands on top of anything else.
 */
export interface Thing { key: string; text: string; kind?: "start" | "end" | "step" | "question" | "note" }
export interface Tie { from: string; to: string; says?: string }
export interface Asked { title: string; shape: "flow" | "map" | "columns"; things: Thing[]; links: Tie[] }

const W = 220, GAP_X = 90, GAP_Y = 36, LANE = 90;
const high = (t: string) => Math.min(220, 84 + Math.max(0, Math.ceil(t.length / 24) - 2) * 22);
const uid = () => crypto.randomUUID();

export function layBoard(raw: Asked): { nodes: BoardNode[]; edges: Edge[] } {
  const things = raw.things.filter((t, i) => t.key && t.text?.trim() && raw.things.findIndex((x) => x.key === t.key) === i).slice(0, 40);
  const has = new Set(things.map((t) => t.key));
  const links = raw.links.filter((l, i) => has.has(l.from) && has.has(l.to) && l.from !== l.to && raw.links.findIndex((x) => x.from === l.from && x.to === l.to) === i).slice(0, 80);
  const ids = new Map(things.map((t) => [t.key, uid()])), nodes: BoardNode[] = [];
  const kindOf = (t: Thing): NodeKind => (t.kind === "question" ? "ellipse" : t.kind === "note" ? "text" : "sticky");
  const put = (t: Thing, x: number, y: number, w = W, h = high(t.text)) => {
    const tone: Tone | undefined = t.kind === "start" || t.kind === "end" ? "signal" : undefined, kind = kindOf(t);
    nodes.push({ id: ids.get(t.key)!, kind, x: Math.round(x), y: Math.round(y), w, h: kind === "ellipse" ? h + 26 : h, text: t.text.trim().slice(0, 240), ...(tone ? { tone } : {}), ...(kind === "text" ? { fontSize: 16 } : {}) });
  };

  if (raw.shape === "map" && things.length > 2) {
    // One in the middle, its own round it, and theirs further out on the same side.
    const deg = (k: string) => links.filter((l) => l.from === k || l.to === k).length;
    const mid = [...things].sort((a, b) => deg(b.key) - deg(a.key))[0], near = new Map<string, string[]>();
    for (const l of links) { near.set(l.from, [...(near.get(l.from) ?? []), l.to]); near.set(l.to, [...(near.get(l.to) ?? []), l.from]); }
    const seen = new Set([mid.key]), first = (near.get(mid.key) ?? []).filter((k) => !seen.has(k) && seen.add(k));
    for (const t of things) if (!seen.has(t.key) && !(near.get(t.key) ?? []).length) { seen.add(t.key); first.push(t.key); }
    const kids = new Map(first.map((k) => [k, [] as string[]])), queue = first.map((k) => [k, k] as const);
    for (let i = 0; i < queue.length; i++) for (const n of near.get(queue[i][0]) ?? []) if (!seen.has(n)) { seen.add(n); kids.get(queue[i][1])!.push(n); (queue as [string, string][]).push([n, queue[i][1]]); }
    const of = new Map(things.map((t) => [t.key, t]));
    put({ ...mid, kind: "start" }, -W / 2, 0, W + 20, 120);
    for (const side of [1, -1]) {
      const own = first.filter((_, i) => (i % 2 ? -1 : 1) === side), tall = own.map((k) => { const mine = high(of.get(k)!.text) + 26, theirs = kids.get(k)!.reduce((s, c) => s + high(of.get(c)!.text) + 26 + GAP_Y, -GAP_Y); return Math.max(mine, theirs); });
      let y = 60 - (tall.reduce((a, b) => a + b, 0) + GAP_Y * Math.max(0, own.length - 1)) / 2;
      own.forEach((k, i) => {
        put(of.get(k)!, side > 0 ? W / 2 + 20 + GAP_X : -W / 2 - GAP_X - W, y + (tall[i] - high(of.get(k)!.text)) / 2);
        let cy = y;
        for (const c of kids.get(k)!) { put(of.get(c)!, side > 0 ? W * 1.5 + 20 + GAP_X * 2 : -W * 2.5 - GAP_X * 2, cy); cy += high(of.get(c)!.text) + 26 + GAP_Y; }
        y += tall[i] + GAP_Y;
      });
    }
  } else if (raw.shape === "columns") {
    // A heading is a thing that points at others and is pointed at by none.
    const heads = things.filter((t) => links.some((l) => l.from === t.key) && !links.some((l) => l.to === t.key));
    const under = new Map(heads.map((h) => [h.key, links.filter((l) => l.from === h.key).map((l) => l.to)])), used = new Set(heads.map((h) => h.key));
    const cols = heads.length ? heads.map((h) => [h, ...under.get(h.key)!.filter((k) => !used.has(k) && used.add(k)).map((k) => things.find((t) => t.key === k)!)]) : [things.splice(0, things.length)];
    const over = things.filter((t) => !used.has(t.key));
    if (heads.length && over.length) cols.push(over);
    cols.forEach((col, c) => { let y = 0; col.forEach((t, i) => { put(i === 0 && heads.length > c ? { ...t, kind: "start" } : t, c * (W + 40), y); y += high(t.text) + 26 + 18; }); });
    return { nodes, edges: [] };
  } else {
    // Each thing one column past the last thing that leads to it. A loop back is left as a loop.
    const col = new Map(things.map((t) => [t.key, 0])), order = new Map(things.map((t, i) => [t.key, i]));
    for (let pass = 0; pass < things.length; pass++) for (const l of links) if (order.get(l.to)! > order.get(l.from)!) col.set(l.to, Math.max(col.get(l.to)!, Math.min(things.length, col.get(l.from)! + 1)));
    // Where an arrow passes over a column it keeps a lane there, or it would run behind the notes in it.
    const cols: (Thing | null)[][] = [];
    for (const t of things) (cols[col.get(t.key)!] ??= []).push(t);
    for (const l of links) for (let c = col.get(l.from)! + 1; c < col.get(l.to)!; c++) cols[c]?.push(null);
    // Long ones turn at the end of the line, the way writing does.
    const rows: (Thing | null)[][][] = [], tallOf = (t: Thing | null) => (t ? high(t.text) + 26 : LANE); const real = cols.filter(Boolean);
    for (let i = 0; i < real.length; i += 6) rows.push(real.slice(i, i + 6));
    let top = 0;
    for (const row of rows) {
      const tall = row.map((c) => c.reduce((s, t) => s + tallOf(t) + GAP_Y, -GAP_Y)), most = Math.max(...tall);
      row.forEach((c, i) => { let y = top + (most - tall[i]) / 2; for (const t of c) { if (t) put(t, i * (W + GAP_X), y); y += tallOf(t) + GAP_Y; } });
      top += most + 90;
    }
  }
  return { nodes, edges: links.map((l) => ({ id: uid(), from: { node: ids.get(l.from)! }, to: { node: ids.get(l.to)! }, ...(l.says?.trim() ? { label: l.says.trim().slice(0, 40) } : {}) })) };
}
