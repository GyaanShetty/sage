import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DEFAULT_LAYOUT, moveTile, normalise, nudgeTile, resizeTile, TILES } from "@/core/home/layout";
import { arrange, balance, connect, radiusFor, RINGS, terrain, weekHours, type Point } from "@/core/home/ontology";
import { greeting, sayNext, sayTasks, type Day } from "@/core/home/say";
import { assess, clampTarget, findHabit, nudgeFor, type Habit } from "@/core/habits";
import { JUMPS } from "@/lib/jumps";
import { LOOK_SCRIPT, readLook } from "@/lib/look";

/* ── the look ────────────────────────────────────────────────────────────── */

test("the picture look is the default, and the terminal is one cookie away", () => {
  assert.equal(readLook("a=1; sage-ui=terminal; b=2"), "terminal");
  assert.equal(readLook("sage-ui=terminal"), "terminal");
  assert.equal(readLook(""), "field");
  assert.equal(readLook("sage-ui=nonsense"), "field");
  assert.equal(readLook("sage-ui=terminals"), "field");
  assert.equal(readLook("not-sage-ui=terminal"), "field");
  // The choice made under the old name was between two other looks.
  assert.equal(readLook("sage-look=terminal"), "field");
});

test("the script that runs before paint agrees with the server about the look", () => {
  for (const cookie of ["", "sage-ui=terminal", "x=1; sage-ui=terminal", "sage-ui=field", "x=1; sage-ui=terminal; y=2", "sage-ui=terminals", "not-sage-ui=terminal"]) {
    let set = "";
    const document = { cookie, documentElement: { setAttribute: (_: string, v: string) => { set = v; } } };
    new Function("document", LOOK_SCRIPT)(document);
    assert.equal(set, readLook(cookie), `cookie: ${cookie || "(none)"}`);
  }
});

/** The palette, as declared. */
const css = fs.readFileSync("app/field.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const hex = (name: string) => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"));
  assert.ok(m, `--${name} is not declared as a hex in field.css`);
  return m[1];
};
const light = (h: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("every ink in the field look can be read on what it is printed on", () => {
  for (const [ink, on] of [
    ["f-ink", "f-panel"], ["f-ink-2", "f-panel"], ["f-ink-3", "f-panel"], ["f-ink-3", "f-ground"], ["f-ink-2", "f-raise"],
    ["on-slate", "f-slate"], ["on-bone", "f-bone"], ["on-cobalt", "f-cobalt"], ["f-steel", "f-panel"], ["f-amber", "f-panel"],
  ]) {
    const c = contrast(hex(ink), hex(on));
    assert.ok(c >= 4.5, `--${ink} on --${on} is ${c.toFixed(2)}:1`);
  }
});

test("nothing in field.css reaches the terminal look", () => {
  // Selectors that style shared elements must be scoped. Its own class
  // prefixes belong to components that only exist in this look, or in both.
  const own = /^(\.fl|\.fb|\.hm|\.look-sw|\.shellframe:has\(\.fl\)|html\[data-look="field"\]|html\[data-look="terminal"\] :is\(\.fl, \.fb\)|from|to|\d+%|:root)/;
  const flat = css.replace(/@(media|supports|keyframes)[^{]*\{/g, "");
  const loose = [...flat.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1].split(/,(?![^(]*\))/)).map((s) => s.trim()).filter((s) => s && !s.startsWith("@") && !own.test(s));
  assert.deepEqual(loose, []);
});

/* ── the board ───────────────────────────────────────────────────────────── */

test("a saved board survives tiles being added and removed", () => {
  const saved = [{ id: "sky", size: "2x2", slab: "cobalt", hidden: false }, { id: "a-tile-that-is-gone" }, { id: "sky" }, { id: "tasks", size: "9x9", slab: "pink" }, null, 4];
  const out = normalise(saved);
  assert.deepEqual(out.slice(0, 2).map((p) => p.id), ["sky", "tasks"]);
  assert.equal(out[0].size, "2x2");
  assert.equal(out[1].size, "2x2", "a size that does not exist falls back");
  assert.equal(out[1].slab, "graphite");
  assert.equal(out.length, TILES.length, "every tile is somewhere");
  assert.ok(out.slice(2).every((p) => p.hidden), "tiles he has never seen wait on the shelf");
  assert.deepEqual(normalise(null), DEFAULT_LAYOUT);
});

test("every tile has a view, and starts at a size it can take", () => {
  const src = fs.readFileSync("features/home/tiles.tsx", "utf8");
  const views = src.slice(src.indexOf("TILE_VIEWS"));
  for (const t of TILES) {
    assert.ok(t.sizes.includes(t.size), `${t.id} starts at ${t.size}`);
    assert.match(views, new RegExp(`\\b${t.id}: \\{ view:`), `${t.id} has nothing to draw`);
  }
  assert.equal(new Set(TILES.map((t) => t.id)).size, TILES.length);
});

test("tiles move, nudge past hidden ones and cycle their sizes", () => {
  const ids = (l: { id: string }[]) => l.map((p) => p.id).join(" ");
  const L = ["tasks", "sky", "markets", "focus"].map((id) => ({ ...DEFAULT_LAYOUT.find((p) => p.id === id)! }));
  assert.equal(ids(moveTile(L, "focus", "sky")), "tasks focus sky markets");
  assert.equal(ids(moveTile(L, "tasks", null)), "sky markets focus tasks");
  assert.equal(moveTile(L, "nope", "sky"), L);
  L[1].hidden = true;
  assert.equal(ids(nudgeTile(L, "tasks", 1).filter((p) => !p.hidden)), "markets tasks focus");
  assert.equal(nudgeTile(L, "tasks", -1), L, "the first tile has nowhere to go");
  let t = L; const seen = new Set<string>();
  for (let i = 0; i < 4; i++) { t = resizeTile(t, "tasks"); seen.add(t[0].size); }
  assert.equal(seen.size, 4);
  assert.equal(t[0].size, "2x2", "round to where it began");
});

/* ── the picture ─────────────────────────────────────────────────────────── */

const point = (id: string, kind: Point["kind"], label: string, at = "2026-12-20T10:00:00Z"): Point => ({ id, kind, label, at, href: "/" });

test("things are joined by the words they share, not by words everything shares", () => {
  const pts = [
    point("1", "note", "Dijkstra shortest paths"), point("2", "task", "Revise Dijkstra"), point("3", "source", "Kafka paper"),
    ...Array.from({ length: 27 }, (_, i) => point(`x${i}`, "money", `Lunch ${"abcdefghijklmnopqrstuvwxyz!"[i]}`)),
  ];
  const e = connect(pts);
  assert.ok(e.some(([a, b]) => a === 0 && b === 1));
  assert.ok(!e.some(([a, b]) => a > 2 && b > 2), "lunch is on almost everything, so it joins nothing");
});

test("distance is age, and every ring is further out than the last", () => {
  assert.ok(radiusFor(0) < radiusFor(1));
  for (let i = 1; i < RINGS.length; i++) assert.ok(radiusFor(RINGS[i].days) > radiusFor(RINGS[i - 1].days));
  assert.equal(radiusFor(365), 1);
  assert.equal(radiusFor(9999), 1, "older than the horizon sits on it");
  const now = Date.parse("2026-12-25T00:00:00Z");
  const { spots, sectors } = arrange([point("a", "task", "x"), point("b", "money", "y", "2020-01-01T00:00:00Z")], now);
  for (const s of spots) assert.ok(Math.hypot(s.x, s.y) <= 1.05);
  assert.ok(Math.abs(sectors[sectors.length - 1].to - sectors[0].from - Math.PI * 2) < 1e-9, "the kinds fill the circle");
  assert.deepEqual(arrange([]), { spots: [], sectors: [] });
});

test("hours are read in his time zone", () => {
  // 20:00 UTC on a Thursday is half past one on Friday in Kolkata.
  const at = "2026-12-24T20:00:00Z";
  assert.equal(weekHours([at], "Asia/Kolkata")[4][1], 1);
  assert.equal(weekHours([at], "UTC")[3][20], 1);
  const land = terrain([at], 4, "Asia/Kolkata", new Date("2026-12-25T06:00:00Z"));
  assert.equal(land.flat().reduce((a, b) => a + b, 0), 1);
});

test("a quiet week shows as quieter than usual", () => {
  const now = Date.parse("2026-12-25T00:00:00Z"), ago = (d: number) => new Date(now - d * 86_400_000).toISOString();
  const b = balance([...Array.from({ length: 8 }, (_, i) => ({ kind: "code" as const, at: ago(8 + i * 2) })), { kind: "task" as const, at: ago(1) }], now);
  const of = (k: string) => b.find((x) => x.kind === k)!;
  assert.ok(of("code").week < of("code").usual);
  assert.ok(of("task").week > of("task").usual);
});

/* ── the sentence ────────────────────────────────────────────────────────── */

const day = (d: Partial<Day>): Day => ({ hour: 9, overdue: 0, dueToday: 0, next: null, eventsLeft: 0, ...d });

test("the headline names one thing and counts several", () => {
  assert.equal(sayTasks(day({ overdue: 1, overdueTitle: "Pay the hostel." })), "Pay the hostel is late.");
  assert.equal(sayTasks(day({ overdue: 2, dueToday: 1 })), "Two tasks are late and one more is due today.");
  assert.equal(sayTasks(day({ dueToday: 12 })), "12 tasks due today.");
  assert.equal(sayTasks(day({})), "Nothing due today.");
  assert.equal(sayTasks(day({ hour: 20 })), "Nothing left for today.");
  assert.equal(sayNext(day({ next: undefined })), "", "an unread calendar is not a clear one");
  assert.equal(sayNext(day({ next: { title: "DBMS", inMin: 1 } })), "DBMS in 1 minute.");
  assert.equal(sayNext(day({ next: { title: "DBMS", inMin: 62 } })), "DBMS in an hour.");
  assert.deepEqual([3, 9, 13, 21].map(greeting), ["Still up", "Good morning", "Good afternoon", "Good evening"]);
});

/* ── habits ──────────────────────────────────────────────────────────────── */

const habit = (perWeek: number): Habit => ({ id: "h", name: "Gym", perWeek, createdAt: "2026-11-01T00:00:00Z" });
const ticks = (...days: string[]) => days.map((d) => ({ habitId: "h", day: d }));

test("a daily streak survives the morning and ends with a missed day", () => {
  const run = ticks("2026-12-22", "2026-12-23", "2026-12-24");
  const s = assess(habit(7), run, "2026-12-25");
  assert.equal(s.streak, 3, "today is not over yet");
  assert.equal(s.atRisk, true);
  assert.equal(assess(habit(7), run, "2026-12-26").streak, 0);
  assert.equal(assess(habit(7), run, "2026-12-26").best, 3);
  assert.equal(assess(habit(7), [...run, ...ticks("2026-12-25")], "2026-12-25").atRisk, false);
});

test("a weekly habit counts weeks and is at risk only when the days run out", () => {
  // 21 December 2026 is a Monday.
  const last = ticks("2026-12-14", "2026-12-16", "2026-12-18");
  const s = assess(habit(3), [...last, ...ticks("2026-12-21")], "2026-12-25");
  assert.equal(s.unit, "week");
  assert.equal(s.streak, 1, "this week still open, last week made it");
  assert.equal(s.atRisk, false, "two to go and three days left");
  assert.equal(assess(habit(3), [...last, ...ticks("2026-12-21")], "2026-12-26").atRisk, true);
  assert.equal(assess(habit(3), last, "2026-12-27").atRisk, false, "one day cannot hold three, so there is nothing to save");
});

test("the evening line is one line or none", () => {
  const s = assess(habit(7), ticks("2026-12-23", "2026-12-24"), "2026-12-25");
  assert.match(nudgeFor([s])!, /^Gym: 2 days so far/);
  assert.equal(nudgeFor([]), null);
  assert.match(nudgeFor([s, { ...s, name: "Read", streak: 9 }])!, /^Read: 9 .* 1 more open\.$/);
  assert.deepEqual([0, 3.4, 99, "x"].map(clampTarget), [1, 3, 7, 7]);
});

test("a habit is found by a word of its name, never guessed between two", () => {
  const all = ["Read 20 pages", "Gym", "One LeetCode", "Read the news"].map((name) => ({ name }));
  assert.equal(findHabit(all, "leetcode")?.name, "One LeetCode");
  assert.equal(findHabit(all, "went to the gym")?.name, "Gym");
  assert.equal(findHabit(all, "I did the leetcode today")?.name, "One LeetCode");
  assert.equal(findHabit(all, "read"), null, "two habits have that word");
  assert.equal(findHabit(all, "Read the news")?.name, "Read the news");
  assert.equal(findHabit(all, "swim"), null);
  assert.equal(findHabit(all, " "), null);
});

test("every jump goes to a page that exists, and no letter is used twice", () => {
  const pages = fs.readFileSync("features/shell/components/pages.ts", "utf8");
  for (const j of JUMPS) assert.ok(pages.includes(`href: "${j.href}"`), `${j.key} goes to ${j.href}, which is not a page`);
  assert.equal(new Set(JUMPS.map((j) => j.key)).size, JUMPS.length);
  assert.ok(!JUMPS.some((j) => j.key === "g"), "g is the key that starts a jump");
});
