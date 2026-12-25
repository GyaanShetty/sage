/**
 * What is on the home screen, where, how big and what colour.
 *
 * Pure, because the interesting part is what happens to a saved arrangement
 * when the app moves on underneath it: a tile that no longer exists must not
 * leave a hole, and a new one must turn up without wiping out the order he
 * chose.
 */

export const SLABS = ["graphite", "slate", "bone", "cobalt"] as const;
export type Slab = (typeof SLABS)[number];

/** Columns × rows. */
export const SIZES = ["1x1", "2x1", "1x2", "2x2", "3x2"] as const;
export type Size = (typeof SIZES)[number];

export interface TileDef {
  id: string;
  name: string;
  /** What it shows, for the shelf. */
  about: string;
  size: Size;
  slab: Slab;
  sizes: readonly Size[];
  /** Starts off the board. */
  shelved?: boolean;
}

export interface Placed { id: string; size: Size; slab: Slab; hidden: boolean }

const all: readonly Size[] = SIZES;

export const TILES: TileDef[] = [
  { id: "tasks", name: "Tasks", about: "What is due, ticked off in place", size: "2x2", slab: "graphite", sizes: ["1x2", "2x1", "2x2", "3x2"] },
  { id: "sky", name: "Sky", about: "The weather, drawn as weather", size: "1x2", slab: "graphite", sizes: all },
  { id: "markets", name: "Markets", about: "Prices with a month behind them", size: "2x2", slab: "graphite", sizes: ["2x1", "1x2", "2x2", "3x2"] },
  { id: "focus", name: "Focus", about: "A timer that logs what it was for", size: "1x1", slab: "slate", sizes: ["1x1", "2x1"] },
  { id: "money", name: "Money", about: "What is left of the month", size: "1x1", slab: "bone", sizes: ["1x1", "2x1"] },
  { id: "agenda", name: "Agenda", about: "Today, hour by hour", size: "1x2", slab: "graphite", sizes: ["1x2", "2x1", "2x2"] },
  { id: "habits", name: "Habits", about: "The week in ticks", size: "2x1", slab: "graphite", sizes: ["1x1", "2x1", "2x2"] },
  { id: "code", name: "LeetCode", about: "Streak, solved, today's problem", size: "2x1", slab: "graphite", sizes: ["1x1", "2x1", "2x2"] },
  { id: "exam", name: "Exam", about: "Days left and the weakest topic", size: "1x1", slab: "cobalt", sizes: ["1x1", "2x1"] },
  { id: "body", name: "Body", about: "Steps, sleep and sessions", size: "1x1", slab: "graphite", sizes: ["1x1", "2x1"] },
  { id: "verse", name: "Verse", about: "One from the Gita each day", size: "2x1", slab: "bone", sizes: ["2x1", "1x2", "2x2"] },
  { id: "brief", name: "Brief", about: "SAGE's read of the day", size: "2x1", slab: "graphite", sizes: ["2x1", "2x2", "1x2"] },
  { id: "mail", name: "Mail", about: "Unread, newest first", size: "1x2", slab: "graphite", sizes: ["1x2", "2x1", "2x2"] },
  { id: "stocks", name: "Stocks", about: "What moved on the NSE, from the crawler", size: "2x2", slab: "graphite", sizes: ["2x1", "1x2", "2x2", "3x2"] },
  { id: "tv", name: "Live TV", about: "A news channel, muted", size: "2x2", slab: "graphite", sizes: ["2x1", "2x2", "3x2"] },
  { id: "music", name: "Music", about: "What is playing, with the controls", size: "1x1", slab: "graphite", sizes: ["1x1", "2x1", "2x2"] },
  { id: "cosmos", name: "Cosmos", about: "NASA's picture of the day", size: "1x1", slab: "graphite", sizes: all },
  { id: "recall", name: "Recall", about: "Something you saved and forgot", size: "2x1", slab: "slate", sizes: ["1x1", "2x1", "1x2"], shelved: true },
];

const BY_ID = new Map(TILES.map((t) => [t.id, t]));
export const tileDef = (id: string): TileDef | undefined => BY_ID.get(id);

const place = (t: TileDef): Placed => ({ id: t.id, size: t.size, slab: t.slab, hidden: !!t.shelved });
export const DEFAULT_LAYOUT: Placed[] = TILES.map(place);

/** Whatever was stored, made safe to render. */
export function normalise(saved: unknown): Placed[] {
  const out: Placed[] = [];
  const seen = new Set<string>();
  for (const raw of Array.isArray(saved) ? saved : []) {
    const r = (raw ?? {}) as Partial<Placed>;
    const def = typeof r.id === "string" ? BY_ID.get(r.id) : undefined;
    if (!def || seen.has(def.id)) continue;
    seen.add(def.id);
    out.push({
      id: def.id,
      size: def.sizes.includes(r.size as Size) ? (r.size as Size) : def.size,
      slab: SLABS.includes(r.slab as Slab) ? (r.slab as Slab) : def.slab,
      hidden: r.hidden === true,
    });
  }
  if (!out.length) return DEFAULT_LAYOUT.map((p) => ({ ...p }));
  // A tile the app has gained since goes on the shelf: visible in the list
  // of what can be added, and not barging into an arrangement he finished.
  for (const t of TILES) if (!seen.has(t.id)) out.push({ ...place(t), hidden: true });
  return out;
}

/** Take `id` to where `before` is. Null means the end. */
export function moveTile(layout: Placed[], id: string, before: string | null): Placed[] {
  if (id === before) return layout;
  const tile = layout.find((p) => p.id === id);
  if (!tile) return layout;
  const rest = layout.filter((p) => p.id !== id);
  const at = before === null ? rest.length : rest.findIndex((p) => p.id === before);
  if (at < 0) return layout;
  return [...rest.slice(0, at), tile, ...rest.slice(at)];
}

/** One step along the board, skipping what is hidden. For the arrow keys. */
export function nudgeTile(layout: Placed[], id: string, step: 1 | -1): Placed[] {
  const shown = layout.filter((p) => !p.hidden);
  const i = shown.findIndex((p) => p.id === id);
  const j = i + step;
  if (i < 0 || j < 0 || j >= shown.length) return layout;
  return step === -1 ? moveTile(layout, id, shown[j].id) : moveTile(layout, shown[j].id, id);
}

export function resizeTile(layout: Placed[], id: string): Placed[] {
  return layout.map((p) => {
    if (p.id !== id) return p;
    const sizes = BY_ID.get(id)!.sizes;
    return { ...p, size: sizes[(sizes.indexOf(p.size) + 1) % sizes.length] };
  });
}

export const paintTile = (layout: Placed[], id: string, slab: Slab): Placed[] =>
  layout.map((p) => (p.id === id ? { ...p, slab } : p));

export const showTile = (layout: Placed[], id: string, shown: boolean): Placed[] =>
  layout.map((p) => (p.id === id ? { ...p, hidden: !shown } : p));
