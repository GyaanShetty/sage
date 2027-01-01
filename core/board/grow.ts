import { intersects, type BoardDoc, type BoardNode, type Edge } from "./types";

/**
 * The next card in a train of thought: one that follows from this, to its
 * right and joined, or one beside it under whatever this one hangs from.
 */
export function grow(doc: BoardDoc, from: string, how: "child" | "next"): { node: BoardNode; edges: Edge[] } | null {
  const me = doc.nodes.find((n) => n.id === from);
  if (!me) return null;
  const parents = doc.edges.filter((e) => "node" in e.to && e.to.node === from && "node" in e.from).map((e) => (e.from as { node: string }).node), up = how === "next" ? parents[0] ?? null : from;
  const w = me.kind === "text" ? 240 : Math.min(220, Math.max(160, me.w)), h = me.kind === "text" ? 48 : 96;
  const node: BoardNode = { id: crypto.randomUUID(), kind: me.kind === "text" ? "text" : "sticky", x: how === "child" ? me.x + me.w + 90 : me.x, y: how === "child" ? me.y + Math.round((me.h - h) / 2) : me.y + me.h + 24, w, h, text: "", tone: me.tone ?? "plain", ...(me.fontSize ? { fontSize: me.fontSize } : {}) };
  // Down past whatever is already there. A frame is a place to be, not a thing in the way.
  const solid = doc.nodes.filter((n) => n.kind !== "frame");
  for (let i = 0; i < 200; i++) {
    const hit = solid.find((n) => intersects({ x: node.x - 8, y: node.y - 8, w: w + 16, h: h + 16 }, n));
    if (!hit) break;
    node.y = hit.y + hit.h + 24;
  }
  return { node, edges: up ? [{ id: crypto.randomUUID(), from: { node: up }, to: { node: node.id }, ...(me.tone ? { tone: me.tone } : {}) }] : [] };
}

/** What was pasted, as cards: a web address on its own, or one note for each paragraph. */
export function readPaste(text: string): { url: string }[] | { text: string }[] {
  const lines = text.trim().split(/\s*\n\s*/).filter(Boolean);
  if (lines.length && lines.length <= 12 && lines.every((l) => /^https?:\/\/\S+$/.test(l))) return lines.map((url) => ({ url }));
  const paras = text.trim().split(/\n\s*\n/).map((t) => t.trim()).filter(Boolean);
  return (paras.length > 24 ? [text.trim()] : paras).map((t) => ({ text: t.slice(0, 2000) }));
}
