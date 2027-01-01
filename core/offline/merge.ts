import type { Doc } from "@/core/brain/md";

/**
 * One note changed in two places, put back together.
 *
 * It goes paragraph by paragraph, from the note both of them started with. What
 * only one side changed is taken from that side. Where both changed the same
 * paragraph, both are kept, one under the other: a line too many can be
 * deleted, and a line that was thrown away can't be brought back.
 */

/** Written the same way whatever order its keys are in, since a database puts them in its own. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).filter(([, x]) => x !== undefined && x !== null).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
/** Short enough to send with every save. */
export function stamp(v: unknown): string {
  const s = canon(v); let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return `${s.length.toString(36)}.${(b >>> 0).toString(36)}${(a >>> 0).toString(36)}`;
}

/** For each of `a`, where it is in `b`, or -1. Order is kept. */
function pair(a: string[], b: string[]): number[] {
  const out = new Array<number>(a.length).fill(-1);
  let s = 0, ea = a.length, eb = b.length;
  while (s < ea && s < eb && a[s] === b[s]) { out[s] = s; s++; }
  while (ea > s && eb > s && a[ea - 1] === b[eb - 1]) { ea--; eb--; out[ea] = eb; }
  const n = ea - s, m = eb - s;
  // Two rewritten books have nothing in common worth an hour's arithmetic.
  if (!n || !m || n * m > 4_000_000) return out;
  const w = m + 1, t = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i * w + j] = a[s + i] === b[s + j] ? t[(i + 1) * w + j + 1] + 1 : Math.max(t[(i + 1) * w + j], t[i * w + j + 1]);
  for (let i = 0, j = 0; i < n && j < m;) if (a[s + i] === b[s + j]) { out[s + i] = s + j; i++; j++; } else if (t[(i + 1) * w + j] >= t[i * w + j + 1]) i++; else j++;
  return out;
}

const HOLDS = new Set(["bulletList", "orderedList", "taskList", "blockquote", "listItem", "taskItem"]);
const words = (n: Doc): string => n.text ?? (n.content ?? []).map(words).join("");
const blank = (n: Doc) => n.type === "paragraph" && !n.content?.length;

function clash(base: Doc[], mine: Doc[], theirs: Doc[]): Doc[] {
  if (mine.length === 1 && theirs.length === 1) {
    const [m] = mine, [t] = theirs, [b] = base;
    if (m.type === t.type && m.type && HOLDS.has(m.type)) {
      // A box ticked on one side is ticked.
      const attrs = { ...t.attrs, ...m.attrs, ...(m.type === "taskItem" ? { checked: canon(m.attrs) === canon(b?.attrs) ? !!t.attrs?.checked : !!m.attrs?.checked } : {}) };
      return [{ ...t, ...(Object.keys(attrs).length ? { attrs } : {}), content: join(base.length === 1 && b.type === m.type ? b.content ?? [] : [], m.content ?? [], t.content ?? []) }];
    }
    // One is the other with more typed on the end.
    const a = words(m), c = words(t);
    if (m.type === t.type && a.startsWith(c)) return [m];
    if (m.type === t.type && c.startsWith(a)) return [t];
  }
  const was = new Set(base.map(canon)), inMine = new Set(mine.map(canon)), inTheirs = new Set(theirs.map(canon));
  // What is as it was on one side and missing from the other was taken out on purpose.
  const kept = theirs.filter((x) => { const k = canon(x); return !(was.has(k) && !inMine.has(k)); });
  return [...kept, ...mine.filter((x) => { const k = canon(x); return !inTheirs.has(k) && !was.has(k) && !blank(x); })];
}

export function join(base: Doc[], mine: Doc[], theirs: Doc[]): Doc[] {
  const b = base.map(canon), m = mine.map(canon), t = theirs.map(canon), toM = pair(b, m), toT = pair(b, t), out: Doc[] = [];
  let i = 0, x = 0, y = 0;
  const settle = (i2: number, x2: number, y2: number) => {
    const B = b.slice(i, i2).join("\n"), M = m.slice(x, x2).join("\n"), T = t.slice(y, y2).join("\n");
    if (M === T || B === T) out.push(...mine.slice(x, x2)); else if (B === M) out.push(...theirs.slice(y, y2));
    else out.push(...clash(base.slice(i, i2), mine.slice(x, x2), theirs.slice(y, y2)));
  };
  for (let k = 0; k < b.length; k++) {
    if (toM[k] < 0 || toT[k] < 0) continue;
    settle(k, toM[k], toT[k]);
    out.push(mine[toM[k]]); i = k + 1; x = toM[k] + 1; y = toT[k] + 1;
  }
  settle(b.length, m.length, t.length);
  return out;
}

export const mergeDocs = (base: Doc | null | undefined, mine: Doc, theirs: Doc): Doc => ({ type: "doc", content: join(base?.content ?? [], mine.content ?? [], theirs.content ?? []) });
