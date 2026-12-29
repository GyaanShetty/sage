/**
 * The cluster on Home: his own things, one tile each, joined.
 *
 * The tiles are laid in rows with no hole anywhere, whatever the order, the
 * number or the width of the screen. What a row has left over is shared out.
 */
export const YOURS = [
  { id: "money", name: "Money", href: "/budget" },
  { id: "habits", name: "Habits", href: "/habits" },
  { id: "focus", name: "Focus", href: "/study" },
  { id: "coming", name: "Coming up", href: "/assets" },
  { id: "people", name: "People", href: "/people" },
  { id: "house", name: "House", href: "/house" },
  { id: "study", name: "Study", href: "/study" },
  { id: "recall", name: "To recall", href: "/review" },
  { id: "notes", name: "Notes", href: "/workspace" },
  { id: "mail", name: "Mail", href: "/mail" },
  { id: "products", name: "Products", href: "/products" },
  { id: "boards", name: "Boards", href: "/board" },
  { id: "code", name: "LeetCode", href: "/code" },
] as const;
export type YourId = (typeof YOURS)[number]["id"];
export interface Tile { id: YourId; wide: boolean; hidden: boolean }

const START: Tile[] = YOURS.map((y) => ({ id: y.id, wide: false, hidden: y.id === "products" }));

/** Whatever was stored, made safe. A tile gained since waits off the board. */
export function tidyYours(raw: unknown): Tile[] {
  const out: Tile[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const t = (x ?? {}) as Partial<Tile>;
    if (YOURS.some((y) => y.id === t.id) && !out.some((o) => o.id === t.id)) out.push({ id: t.id!, wide: t.wide === true, hidden: t.hidden === true });
  }
  if (!out.length) return START.map((t) => ({ ...t }));
  for (const t of START) if (!out.some((o) => o.id === t.id)) out.push({ ...t, hidden: true });
  return out;
}

export function packYours(tiles: Tile[], cols: number): { id: YourId; span: number }[] {
  const left = tiles.filter((t) => !t.hidden), out: { id: YourId; span: number }[] = [];
  while (left.length) {
    const row: { id: YourId; span: number }[] = [];
    let room = cols;
    while (room > 0) {
      const i = left.findIndex((t) => Math.min(cols, t.wide ? 2 : 1) <= room);
      if (i < 0) break;
      const [t] = left.splice(i, 1), span = Math.min(cols, t.wide ? 2 : 1);
      row.push({ id: t.id, span }); room -= span;
    }
    for (let i = 0; room > 0; i = (i + 1) % row.length, room--) row[i].span++;
    out.push(...row);
  }
  return out;
}

/** One place along, past whatever is hidden. */
export function moveYours(tiles: Tile[], id: YourId, step: 1 | -1): Tile[] {
  const at = tiles.findIndex((t) => t.id === id);
  let to = at + step;
  while (tiles[to]?.hidden) to += step;
  if (at < 0 || !tiles[to]) return tiles;
  const out = [...tiles]; [out[at], out[to]] = [out[to], out[at]];
  return out;
}
