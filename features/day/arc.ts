import { clamp, type Frame } from "@/features/earth/dive";

export interface Bead { id: string; hour: number; text: string; /** Which line of labels it hangs on. −1 has no room for one. */ row: number; /** The room its label takes. */ w: number }

/**
 * The day's things along the line, with their names under it.
 *
 * Names that would run into each other hang lower, three deep at most, and on
 * a phone two. One with nowhere to go keeps its dot: the list below has it.
 */
export function onArc(slots: { hour: number; text: string }[], f: Frame): Bead[] {
  const small = f.w < 700, rows: [number, number][][] = small ? [[], []] : [[], [], []];
  const Ra = f.r + 20, reach = Math.asin(clamp((f.w / 2 - (small ? 22 : 46)) / Ra, 0.2, 0.96));
  return [...slots].sort((a, b) => a.hour - b.hour).map((s, i) => {
    const w = Math.min(small ? 132 : 190, 62 + s.text.length * 7), x = clamp(f.w / 2 + Math.sin(((s.hour - 12) / 12) * reach) * Ra, w / 2 + 8, f.w - w / 2 - 8);
    const a = x - w / 2 - 6, b = x + w / 2 + 6, row = rows.findIndex((r) => r.every(([p, q]) => b < p || a > q));
    if (row >= 0) rows[row].push([a, b]);
    return { id: `${i}-${s.hour}`, hour: s.hour, text: s.text, row, w };
  });
}
