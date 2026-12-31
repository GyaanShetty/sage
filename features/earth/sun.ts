/**
 * Where the sun is, and which way the planet is turned under the camera.
 *
 * The light on Home is the real light: the edge of night crosses India on the
 * picture at the minute it crosses it outside. Good to about a third of a
 * degree, which is less than the width of the sun.
 */
export type Vec = readonly [number, number, number];
const D = Math.PI / 180;

/** The point on the ground with the sun straight over it. */
export function under(sunAt: Date): { lat: number; lon: number } {
  const n = sunAt.getTime() / 86_400_000 + 2440587.5 - 2451545;
  const L = 280.46 + 0.9856474 * n, g = (357.528 + 0.9856003 * n) * D;
  const lam = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * D, tilt = (23.439 - 4e-7 * n) * D;
  const ra = Math.atan2(Math.cos(tilt) * Math.sin(lam), Math.cos(lam)) / D, spin = 280.46061837 + 360.98564736629 * n;
  return { lat: Math.asin(Math.sin(tilt) * Math.sin(lam)) / D, lon: ((((ra - spin + 180) % 360) + 360) % 360) - 180 };
}

/** x to 0°E, y to the north pole, z to 90°W: right-handed, north up. */
export const ground = (lat: number, lon: number): Vec => [Math.cos(lat * D) * Math.cos(lon * D), Math.sin(lat * D), -Math.cos(lat * D) * Math.sin(lon * D)];

const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec): Vec => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The camera over a point. `roll` turns the picture: 180 puts south at the top. */
export interface Eye { lat: number; lon: number; roll: number }
export interface Axes { right: Vec; up: Vec; out: Vec }
export function axes({ lat, lon, roll }: Eye): Axes {
  const out = ground(lat, lon), east = unit(cross([0, 1, 0], out)), north = cross(out, east);
  const c = Math.cos(roll * D), s = Math.sin(roll * D);
  const mix = (a: Vec, b: Vec, x: number, y: number): Vec => [a[0] * x + b[0] * y, a[1] * x + b[1] * y, a[2] * x + b[2] * y];
  return { right: mix(east, north, c, -s), up: mix(north, east, c, s), out };
}
/** A direction as the camera has it: right, up, towards you. */
export const seen = (a: Axes, v: Vec): Vec => [dot(a.right, v), dot(a.up, v), dot(a.out, v)];

/** How high the sun stands over a place, in degrees. Below nought is night. */
export const height = (at: Date, lat: number, lon: number): number => { const s = under(at); return Math.asin(dot(ground(s.lat, s.lon), ground(lat, lon))) / D; };
