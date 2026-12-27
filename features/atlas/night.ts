/**
 * Where it is dark.
 *
 * The sun is overhead at one point on the ground, and everywhere more than a
 * quarter turn from it is in night. Good to a degree or so, which on a world
 * map is less than the width of the line.
 */

const RAD = Math.PI / 180;

/** The point the sun is directly above. */
export function subsolar(at: Date): { lat: number; lon: number } {
  const days = at.getTime() / 86_400_000 - 10_957.5; // since noon UTC, 1 Jan 2000
  const mean = (280.46 + 0.9856474 * days) % 360;
  const orbit = (357.528 + 0.9856003 * days) % 360;
  const along = mean + 1.915 * Math.sin(orbit * RAD) + 0.02 * Math.sin(2 * orbit * RAD);
  const tilt = 23.439 - 0.0000004 * days;
  const lat = Math.asin(Math.sin(tilt * RAD) * Math.sin(along * RAD)) / RAD;
  const rise = Math.atan2(Math.cos(tilt * RAD) * Math.sin(along * RAD), Math.cos(along * RAD)) / RAD;
  const sidereal = (280.46062 + 360.98564737 * days) % 360;
  return { lat, lon: ((((rise - sidereal + 180) % 360) + 360) % 360) - 180 };
}

/** Whether the sun is below the horizon there. */
export function isNight(lat: number, lon: number, at: Date): boolean {
  const s = subsolar(at);
  return Math.sin(lat * RAD) * Math.sin(s.lat * RAD)
    + Math.cos(lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((lon - s.lon) * RAD) < 0;
}

/**
 * The dark half as a ring of points, from one edge of the map to the other and
 * closed over whichever pole is in winter. `turn` slides it a whole world over,
 * for a map that repeats.
 */
export function nightRing(at: Date, turn = 0): [number, number][] {
  const s = subsolar(at);
  // Dead on the equinox the line runs through both poles and has no slope.
  const lean = Math.tan((Math.abs(s.lat) < 0.05 ? 0.05 : s.lat) * RAD);
  const ring: [number, number][] = [];
  for (let lon = -180; lon <= 180; lon += 2) {
    ring.push([Math.atan(-Math.cos((lon - s.lon) * RAD) / lean) / RAD, lon + 360 * turn]);
  }
  const pole = s.lat > 0 ? -89 : 89;
  ring.push([pole, 180 + 360 * turn], [pole, -180 + 360 * turn]);
  return ring;
}
