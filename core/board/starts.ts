import { emptyBoard, type BoardDoc, type BoardNode, type Edge, type NodeKind, type Tone } from "./types";

/**
 * Boards that open with something on them.
 *
 * An empty sheet is a hard place to begin. Each of these is ordinary notes and
 * arrows, so anything on it can be moved, rewritten or thrown away.
 */
export const STARTS = [
  { id: "blank", name: "Empty sheet", say: "Nothing on it" },
  { id: "week", name: "Week", say: "Seven days and a list" },
  { id: "path", name: "Timeline", say: "Steps, joined in order" },
  { id: "map", name: "Idea map", say: "One thing and what hangs off it" },
  { id: "weigh", name: "Weigh it up", say: "For, against, and the call" },
] as const;
export type StartId = (typeof STARTS)[number]["id"];

export function startBoard(title: string, start: string): BoardDoc {
  const doc = emptyBoard(title), nodes: BoardNode[] = [], edges: Edge[] = [];
  const put = (kind: NodeKind, x: number, y: number, w: number, h: number, text: string, tone?: Tone, fontSize?: number) => {
    const n: BoardNode = { id: crypto.randomUUID(), kind, x, y, w, h, text, ...(tone ? { tone } : {}), ...(fontSize ? { fontSize } : {}) };
    nodes.push(n);
    return n.id;
  };
  const join = (a: string, b: string) => edges.push({ id: crypto.randomUUID(), from: { node: a }, to: { node: b } });

  if (start === "week") {
    ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"].forEach((d, i) => put("frame", i * 240, 0, 220, 420, d));
    put("sticky", 0, 480, 460, 160, "Has to happen this week", "signal");
    put("sticky", 480, 480, 460, 160, "Can wait");
  } else if (start === "path") {
    const steps = ["Where it starts", "First thing to do", "Then this", "Check it works", "Done"];
    const ids = steps.map((t, i) => put("sticky", i * 270, i % 2 ? 170 : 0, 220, 104, t, i === steps.length - 1 ? "signal" : undefined));
    ids.slice(1).forEach((id, i) => join(ids[i], id));
  } else if (start === "map") {
    const mid = put("ellipse", 330, 190, 240, 130, "The thing itself", "signal");
    ([[0, 0, "Why it matters"], [680, 0, "Who it is for"], [0, 400, "What it needs"], [680, 400, "What could stop it"], [340, 440, "The first step"]] as const).forEach(([x, y, t]) => join(mid, put("sticky", x, y, 220, 110, t)));
  } else if (start === "weigh") {
    put("text", 0, -80, 740, 50, "What is being decided?", undefined, 34);
    put("frame", 0, 20, 360, 380, "For"); put("frame", 380, 20, 360, 380, "Against");
    put("sticky", 20, 50, 320, 90, "The best reason to"); put("sticky", 400, 50, 320, 90, "The best reason not to");
    put("sticky", 0, 430, 740, 110, "The call, and the date it was made", "signal");
  }
  return { ...doc, nodes, edges };
}

/** Just enough of a board to draw it small: boxes, lines and ink, no words. */
export interface Sketch { view: [number, number, number, number]; boxes: [number, number, number, number, 0 | 1 | 2][]; lines: number[][]; ink: number[][] }

export function sketchOf(doc: BoardDoc): Sketch | null {
  const nodes = doc.nodes.slice(0, 80), strokes = doc.strokes.slice(0, 60);
  const xs: number[] = [], ys: number[] = [];
  for (const n of nodes) { xs.push(n.x, n.x + n.w); ys.push(n.y, n.y + n.h); }
  for (const s of strokes) for (let i = 0; i + 1 < s.pts.length; i += 2) { xs.push(s.pts[i]); ys.push(s.pts[i + 1]); }
  if (!xs.length) return null;
  const least = (a: number[]) => a.reduce((x, y) => Math.min(x, y), Infinity), most = (a: number[]) => a.reduce((x, y) => Math.max(x, y), -Infinity);
  const x0 = least(xs), y0 = least(ys), pad = Math.max(24, Math.max(most(xs) - x0, most(ys) - y0) * 0.06), r = Math.round;
  const by = new Map(nodes.map((n) => [n.id, n]));
  const end = (e: Edge["from"]) => { if (!("node" in e)) return [r(e.x), r(e.y)]; const n = by.get(e.node); return n ? [r(n.x + n.w / 2), r(n.y + n.h / 2)] : null; };
  return {
    view: [r(x0 - pad), r(y0 - pad), r(most(xs) - x0 + pad * 2), r(most(ys) - y0 + pad * 2)],
    boxes: nodes.filter((n) => n.kind !== "text").map((n) => [r(n.x), r(n.y), r(n.w), r(n.h), n.kind === "frame" ? 1 : n.kind === "ellipse" ? 2 : 0]),
    lines: doc.edges.slice(0, 80).map((e) => { const a = end(e.from), b = end(e.to); return a && b ? [...a, ...b] : null; }).filter((l) => l !== null),
    ink: strokes.map((s) => { const n = s.pts.length / 2, by = Math.max(1, Math.ceil(n / 24)), out: number[] = []; for (let i = 0; i < n; i += by) out.push(r(s.pts[i * 2]), r(s.pts[i * 2 + 1])); out.push(r(s.pts[(n - 1) * 2]), r(s.pts[(n - 1) * 2 + 1])); return out; }),
  };
}
