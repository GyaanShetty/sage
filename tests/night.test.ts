import test from "node:test";
import assert from "node:assert/strict";
import { isNight, nightRing, subsolar } from "@/features/atlas/night";

const near = (a: number, b: number, by: number, what: string) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);

test("the sun is where the almanac puts it", () => {
  // Solstices and an equinox, at noon UTC, when it is over Greenwich give or
  // take the quarter hour the clock and the sun disagree by.
  near(subsolar(new Date("2026-06-21T12:00:00Z")).lat, 23.44, 0.1, "midsummer");
  near(subsolar(new Date("2026-12-21T12:00:00Z")).lat, -23.44, 0.1, "midwinter");
  near(subsolar(new Date("2026-03-20T14:46:00Z")).lat, 0, 0.1, "the March equinox");
  near(subsolar(new Date("2026-12-27T12:00:00Z")).lon, 0, 4, "noon at Greenwich");
  near(subsolar(new Date("2026-12-27T06:30:00Z")).lon, 82.5, 4, "noon in India");
});

test("night falls on the right side of the world", () => {
  const noonInIndia = new Date("2026-12-27T06:30:00Z");
  assert.equal(isNight(12.97, 77.59, noonInIndia), false, "Bengaluru at midday");
  assert.equal(isNight(40.71, -74, noonInIndia), true, "New York at half past one in the morning");
  assert.equal(isNight(80, 77, noonInIndia), true, "the Arctic in December");
  assert.equal(isNight(-80, -100, noonInIndia), false, "the Antarctic in December");
});

test("the dark ring closes over the pole that is in winter", () => {
  const winter = nightRing(new Date("2026-12-27T06:30:00Z"));
  const summer = nightRing(new Date("2026-06-27T06:30:00Z"));
  assert.equal(winter.at(-1)![0], 89);
  assert.equal(summer.at(-1)![0], -89);
  assert.ok(winter.every(([lat, lon]) => Number.isFinite(lat) && lon >= -180 && lon <= 180));
  assert.equal(nightRing(new Date("2026-12-27T06:30:00Z"), 1)[0][1], 180, "one world over");
});
