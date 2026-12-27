/** A small camera: points in a room onto a flat canvas. y is up. */

export interface Point { x: number; y: number; /** Pixels per unit at that depth. */ s: number; /** Further away is larger. */ z: number }
export interface Camera { yaw: number; pitch: number; dist: number }
export type Project = (x: number, y: number, z: number) => Point;

/** `fit` is how many pixels one unit is at the centre of the room. */
export function camera(c: Camera, cx: number, cy: number, fit: number): Project {
  const cosY = Math.cos(c.yaw), sinY = Math.sin(c.yaw), cosP = Math.cos(c.pitch), sinP = Math.sin(c.pitch);
  return (x, y, z) => {
    const a = x * cosY + z * sinY, b = z * cosY - x * sinY;
    const up = y * cosP - b * sinP, deep = b * cosP + y * sinP;
    // Never through the lens: a point behind the eye would come out mirrored.
    const s = (fit * c.dist) / Math.max(c.dist * 0.15, c.dist + deep);
    return { x: cx + a * s, y: cy - up * s, s, z: deep };
  };
}

/** The angle that brings a point at `angle` round the y axis to the front. */
export const facing = (x: number, z: number): number => Math.atan2(x, -z);

/** The short way round from one angle to another. */
export function toward(from: number, to: number): number {
  const d = (to - from) % (Math.PI * 2);
  return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d;
}

/** `n` cells of a square grid, nearest the middle first, so any number of them makes a disc. */
export function spiral(n: number): [number, number][] {
  const out: [number, number][] = [], r = Math.ceil(Math.sqrt(n / Math.PI)) + 1;
  for (let x = -r; x <= r; x++) for (let z = -r; z <= r; z++) out.push([x, z]);
  return out.sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || Math.atan2(a[1], a[0]) - Math.atan2(b[1], b[0])).slice(0, n);
}
