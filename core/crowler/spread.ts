/** Companies in each one per cent of movement, everything past eight gathered at the ends. */
export interface Bin { n: number; side: "up" | "dn"; say: string }
const EDGE = 8;

export function spreadOf(changes: number[]): Bin[] {
  const bins: Bin[] = Array.from({ length: EDGE * 2 }, (_, i) => {
    const from = i - EDGE, far = Math.max(Math.abs(from), Math.abs(from + 1)), near = far - 1, way = from < 0 ? "fell" : "rose";
    return { n: 0, side: from < 0 ? "dn" : "up", say: far === EDGE ? `${way} more than ${near}%` : near === 0 ? `${way} less than 1%` : `${way} ${near} to ${far}%` };
  });
  for (const c of changes) if (c && Number.isFinite(c)) bins[Math.max(0, Math.min(EDGE * 2 - 1, c < 0 ? Math.ceil(c) - 1 + EDGE : Math.floor(c) + EDGE))].n++;
  return bins;
}
