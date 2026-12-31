/** Where things in the camera's picture fall on the screen, and how far away a hand is. No page here. */

/** A picture stretched to cover a box loses its edges. A place in the picture comes out as -1..1 across the box, y up. */
export function onScreen(x: number, y: number, pic: { w: number; h: number }, box: { w: number; h: number }): { x: number; y: number } {
  const k = Math.max(box.w / Math.max(1, pic.w), box.h / Math.max(1, pic.h));
  return { x: ((x - 0.5) * pic.w * k * 2) / box.w, y: (-(y - 0.5) * pic.h * k * 2) / box.h };
}
/** A palm is about nine centimetres from wrist to knuckle, so how big it looks says how far off it is. In metres. */
export function handAway(size: number, pic: { w: number; h: number }, box: { w: number; h: number }, fov: number): number {
  const k = Math.max(box.w / Math.max(1, pic.w), box.h / Math.max(1, pic.h)), share = (size * pic.h * k) / box.h;
  return Math.min(3, Math.max(0.15, 0.09 / (share * 2 * Math.tan((fov * Math.PI) / 360))));
}

export type PanelId = "today" | "water" | "tasks" | "next" | "markets" | "sound" | "globe";
export const PANELS: { id: PanelId; name: string }[] = [{ id: "today", name: "Today" }, { id: "tasks", name: "Tasks" }, { id: "water", name: "Water" }, { id: "next", name: "Coming up" }, { id: "markets", name: "Markets" }, { id: "sound", name: "Sound" }, { id: "globe", name: "Globe" }];
/** Degrees round from straight ahead, metres up, and size. */
export interface Place { turn: number; up: number; away: number; size: number }
/**
 * Two at each side, so your face stays clear. On a phone held upright there is
 * room for one across, so they stand round you and you turn to them.
 */
export function layout(wide: boolean): Record<PanelId, Place> {
  const p = (turn: number, up: number, size = 1, away = 1.25): Place => ({ turn, up, away, size });
  return wide
    ? { today: p(-25, 0.2, 0.92, 1.4), water: p(-25, -0.24, 0.92, 1.4), tasks: p(25, 0.17, 0.92, 1.4), next: p(25, -0.29, 0.92, 1.4), markets: p(-55, 0), sound: p(55, 0), globe: p(0, 0.02, 1, 1.35) }
    : { today: p(0, 0.3, 0.72), water: p(0, -0.05, 0.72), tasks: p(-34, 0.05, 0.8), next: p(34, 0.05, 0.8), markets: p(-68, 0.05, 0.8), sound: p(68, 0.05, 0.8), globe: p(34, -0.33, 0.6, 1.3) };
}
export const tidyPlaces = (raw: unknown): Partial<Record<PanelId, Place>> => {
  const out: Partial<Record<PanelId, Place>> = {}, ok = (v: unknown, lo: number, hi: number): v is number => typeof v === "number" && v >= lo && v <= hi;
  for (const { id } of PANELS) { const p = (raw as Record<string, Partial<Place>> | null)?.[id]; if (p && ok(p.turn, -180, 180) && ok(p.up, -1.5, 1.5) && ok(p.away, 0.4, 4) && ok(p.size, 0.3, 3)) out[id] = { turn: p.turn, up: p.up, away: p.away, size: p.size }; }
  return out;
};
