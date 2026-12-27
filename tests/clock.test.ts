import { test } from "node:test";
import assert from "node:assert/strict";
import { fromUtc, toUtc } from "../lib/clock";

const winter = new Date("2026-01-15T12:00:00Z"), summer = new Date("2026-07-15T12:00:00Z");

test("a stored time reads as the time on the wall", () => {
  assert.equal(fromUtc("03:00", "Asia/Kolkata", winter), "08:30");
  assert.equal(fromUtc("20:15", "Asia/Kolkata", winter), "01:45"); // over midnight
  assert.equal(fromUtc("12:00", "America/New_York", winter), "07:00");
  assert.equal(fromUtc("12:00", "America/New_York", summer), "08:00");
});

test("and goes back to what was stored", () => {
  for (const tz of ["Asia/Kolkata", "America/New_York", "Pacific/Auckland", "UTC"])
    for (const t of ["00:00", "05:29", "08:30", "23:59"]) assert.equal(fromUtc(toUtc(t, tz, summer), tz, summer), t);
});

test("something that is not a time is left alone", () => assert.equal(toUtc("", "Asia/Kolkata"), ""));
