import type { Look } from "./scene";
import type { Eye } from "./sun";
import { TZ } from "@/lib/config";

/** Where the camera is for each part of the way in, so the login's last frame and Home's first are one move. */
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const easeOut = (k: number) => 1 - (1 - clamp(k)) ** 4;
export const easeIn = (k: number) => clamp(k) ** 3;
export const easeBoth = (k: number) => { const x = clamp(k); return x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2; };

/** The meridian the clock keeps, near enough: the middle of the country it is for. */
export function meridian(now = new Date()): number {
  try {
    const f = (tz: string) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(now).map((p) => [p.type, Number(p.value)]));
    const at = (o: Record<string, number>) => Date.UTC(o.year, o.month - 1, o.day, o.hour, o.minute);
    return ((at(f(TZ)) - at(f("UTC"))) / 3_600_000) * 15 - 3.5;
  } catch { return 79; }
}

export const eyeMix = (a: Eye, b: Eye, k: number): Eye => ({ lat: mix(a.lat, b.lat, k), lon: mix(a.lon, b.lon, k), roll: mix(a.roll, b.roll, k) });

/** Home's picture: over the north, looking south, so the sun comes up on the left and goes down on the right like the day does on a page. */
export interface Frame { w: number; h: number; top: number; r: number }
export function framed(w: number, h: number): Frame {
  const narrow = w < 700, top = narrow ? 196 : clamp(h * 0.36, 190, 280);
  return { w, h, top, r: narrow ? Math.max(w * 0.86, 320) : clamp(w * 0.6, 460, 1100) };
}
export const resting = (f: Frame, lon: number, at: Date): Look => ({ x: f.w / 2, y: f.top + f.r, r: f.r, eye: { lat: 53, lon, roll: 180 }, at });

const KEY = "sage-arrive";
/** Left by the login for Home, and read once. */
export const arrive = { say: () => { try { sessionStorage.setItem(KEY, "1"); } catch { /* it just starts where it ends */ } }, take: () => { try { const y = sessionStorage.getItem(KEY) !== "0"; sessionStorage.setItem(KEY, "0"); return y; } catch { return false; } } };
