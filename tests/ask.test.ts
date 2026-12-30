import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { UIMessage } from "ai";
import { buildChart, linkOf, readSpecId, sayHalf, sayValue, SERIES_IDS, specId, tidySpec, titleOf, type ByDay } from "@/core/chart";
import { byRule, fitDay, holes, type Loose } from "@/core/day/fit";
import { layBoard, type Asked } from "@/core/board/lay";
import { ASK_FIRST, lighten, settle, splitNext, trim, undoOf, waysIn } from "@/core/ask";
import { addDays } from "@/core/habits";
import { pinChart, tidyYours } from "@/core/home/yours";

const TODAY = "2026-12-30";
const run = (n: number, f: (i: number) => number | null): ByDay => new Map(Array.from({ length: n }, (_, i) => [addDays(TODAY, -i), f(i)] as const).filter((x): x is readonly [string, number] => x[1] !== null));

test("a chart's name says all of it, and only a real one can be read back", () => {
  for (const series of SERIES_IDS) for (const days of [7, 30, 90, 365]) for (const by of ["day", "week", "month", "weekday"]) {
    const s = tidySpec({ series, days, by, against: "sleep" })!;
    assert.deepEqual(readSpecId(specId(s)), s);
  }
  assert.equal(specId(tidySpec({ series: "steps", days: 30, by: "day", against: "sleep" })!), "chart:steps.30.day.sleep");
  for (const bad of ["chart:", "chart:steps", "chart:toString.30.day", "chart:steps.30.day.steps", "chart:steps.9999.day", "steps.30.day", null, 4]) assert.equal(readSpecId(bad), null, String(bad));
  assert.equal(tidySpec({ series: "steps", days: 365, by: "day" })!.by, "week", "a year of days is not a bar chart");
  assert.equal(titleOf(tidySpec({ series: "spend", days: 90, by: "weekday" })!), "Spending, by day of the week");
});

test("a day with nothing written is unknown for sleep and nothing for spending", () => {
  const sleep = buildChart(tidySpec({ series: "sleep", days: 7 })!, TODAY, { sleep: new Map([[TODAY, 7], [addDays(TODAY, -2), 5]]) }).halves[0];
  assert.equal(sleep.dots.filter((d) => d.v === null).length, 5); assert.equal(sleep.average, 6); assert.equal(sleep.total, null);
  const spend = buildChart(tidySpec({ series: "spend", days: 7 })!, TODAY, { spend: new Map([[TODAY, 700]]) }).halves[0];
  assert.equal(spend.dots.filter((d) => d.v === 0).length, 6); assert.equal(spend.average, 100); assert.equal(spend.total, 700);
  assert.equal(sayHalf(buildChart(tidySpec({ series: "steps", days: 30 })!, TODAY, {}).halves[0], tidySpec({ series: "steps", days: 30 })!), "Nothing recorded in 30 days.");
});

test("weeks add up to the same total as the days in them", () => {
  const spend = run(30, (i) => i * 10), day = buildChart(tidySpec({ series: "spend", days: 30, by: "day" })!, TODAY, { spend }).halves[0], week = buildChart(tidySpec({ series: "spend", days: 30, by: "week" })!, TODAY, { spend }).halves[0];
  const sum = (h: typeof day) => h.dots.reduce((a, d) => a + (d.v ?? 0), 0);
  assert.equal(sum(day), sum(week)); assert.equal(sum(day), day.total);
  const wd = buildChart(tidySpec({ series: "spend", days: 28, by: "weekday" })!, TODAY, { spend: run(28, () => 50) }).halves[0];
  assert.deepEqual(wd.dots.map((d) => d.v), Array(7).fill(50)); assert.equal(wd.dots[0].tick, "Mon");
});

test("a change is only said against a stretch that was recorded too", () => {
  const spec = tidySpec({ series: "spend", days: 30 })!;
  assert.equal(Math.round(buildChart(spec, TODAY, { spend: run(60, (i) => (i < 30 ? 200 : 100)) }).halves[0].change!), 100);
  assert.equal(buildChart(spec, TODAY, { spend: run(30, () => 200) }).halves[0].change, null);
});

test("two things are said to go together only when the days bear it out", () => {
  const days = Array.from({ length: 40 }, (_, i) => addDays(TODAY, -i));
  const a = run(40, (i) => 1000 * (i % 9)), same = run(40, (i) => (i % 9) + 1), other = run(40, (i) => 10 - (i % 9)), noise = run(40, (i) => (i * 7919) % 13);
  const up = linkOf(a, same, days, ["steps", "sleep"])!, down = linkOf(a, other, days, ["steps", "sleep"])!;
  assert.ok(up.r > 0.99); assert.match(up.say, /rise and fall together/); assert.match(up.say, /doesn't show one causes/); assert.ok(up.split!.high > up.split!.low);
  assert.ok(down.r < -0.99); assert.match(down.say, /opposite ways/);
  const none = linkOf(a, noise, days, ["steps", "sleep"])!; assert.match(none.say, /don't move together/); assert.equal(none.split, null);
  assert.equal(linkOf(run(5, (i) => i), run(5, (i) => i), days, ["steps", "sleep"]), null, "five days prove nothing");
});

test("figures are said the way they are written elsewhere", () => {
  assert.equal(sayValue("sleep", 7.5), "7h 30m"); assert.equal(sayValue("spend", 125000), "₹1.3L"); assert.equal(sayValue("study", 95), "1h 35m"); assert.equal(sayValue("weight", 71.4), "71.4 kg"); assert.equal(sayValue("steps", 8123.4), "8,123");
});

const t = (id: string, priority = 2, due: string | null = null): Loose => ({ id, title: id.toUpperCase(), priority, due });

test("a planned day never has two things at once, and never one in the past", () => {
  const tasks = Array.from({ length: 12 }, (_, i) => t(`t${i}`, i % 4, i % 3 ? null : addDays(TODAY, -1))), busy = [{ from: 540, to: 660 }, { from: 780, to: 840 }, { from: 830, to: 900 }];
  for (const now of [0, 500, 700, 1000, 1200, 1310]) {
    const { placed, left } = fitDay(tasks, tasks.map((x, i) => ({ id: x.id, minutes: 15 + ((i * 37) % 120), part: (["morning", "afternoon", "evening", "any"] as const)[i % 4] })), busy, now);
    const all = [...busy, ...placed.map((p) => ({ from: p.from, to: p.from + p.minutes }))].sort((a, b) => a.from - b.from);
    for (const p of placed) { assert.ok(p.from >= Math.max(now, 480) && p.from + p.minutes <= 1320, `${now} ${p.from}`); assert.equal(p.from % 15, 0); for (const b of busy) assert.ok(p.from + p.minutes <= b.from || p.from >= b.to); }
    for (const p of placed) assert.equal(all.filter((x) => x.from < p.from + p.minutes && x.to > p.from).length, 1);
    assert.equal(placed.length + left.length, tasks.length);
  }
});

test("a plan ignores tasks that don't exist and lengths that make no sense", () => {
  const { placed } = fitDay([t("a"), t("b")], [{ id: "ghost", minutes: 30 }, { id: "a", minutes: NaN }, { id: "a", minutes: 30 }, { id: "b", minutes: 9000 }], [], 480);
  assert.deepEqual(placed.map((p) => [p.id, p.minutes]), [["a", 30], ["b", 180]]);
  assert.deepEqual(byRule([t("c"), t("late", 3, addDays(TODAY, -4)), t("now", 1, TODAY), t("hot", 0)], TODAY).map((w) => w.id), ["late", "now", "hot", "c"]);
  assert.deepEqual(holes([{ from: 600, to: 660 }], 480, 1320), [{ from: 480, to: 590 }, { from: 670, to: 1320 }]);
});

test("nothing drawn from words lands on anything else, and every arrow has two ends", () => {
  const things = Array.from({ length: 14 }, (_, i) => ({ key: `k${i}`, text: "word ".repeat(1 + (i * 3) % 14), kind: (["start", "step", "question", "note"] as const)[i % 4] }));
  const links = [...Array.from({ length: 13 }, (_, i) => ({ from: `k${Math.floor(i / 2)}`, to: `k${i + 1}`, says: "yes" })), { from: "k9", to: "k1" }, { from: "k0", to: "nobody" }, { from: "k2", to: "k2" }];
  const chain = Array.from({ length: 13 }, (_, i) => ({ from: `k${i}`, to: `k${i + 1}` }));
  for (const shape of ["flow", "map", "columns"] as const) for (const l of [links, chain, []]) {
    const { nodes, edges } = layBoard({ title: "x", shape, things, links: l } as Asked), ids = new Set(nodes.map((n) => n.id));
    assert.equal(nodes.length, 14, shape); assert.equal(ids.size, 14);
    for (const [i, a] of nodes.entries()) for (const b of nodes.slice(i + 1)) assert.ok(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y, `${shape}: "${a.text}" on "${b.text}"`);
    for (const e of edges) assert.ok(ids.has((e.from as { node: string }).node) && ids.has((e.to as { node: string }).node));
  }
});

test("what to ask next is taken off the end of an answer", () => {
  assert.deepEqual(splitNext("You are fine.\n\nNext: Show my sleep | Plan my day | Go"), { body: "You are fine.", next: ["Show my sleep", "Plan my day"] });
  assert.deepEqual(splitNext("Next week is busy.\nNothing else."), { body: "Next week is busy.\nNothing else.", next: [] });
  for (const cut of ["\nN", "\nNex", "\nNext", "\nNext:"]) assert.equal(splitNext(`Done.${cut}`).body.trim(), "Done.", cut);
  assert.equal(splitNext("**Next:** a longer one").next[0], "a longer one");
});

const msg = (id: string, role: "user" | "assistant", parts: unknown[]) => ({ id, role, parts }) as UIMessage;

test("a picture is sent once, and never written into the chat", () => {
  const pic = { type: "file", mediaType: "image/jpeg", filename: "bill.jpg", url: "data:image/jpeg;base64,AAAA" };
  assert.deepEqual(lighten([pic] as UIMessage["parts"]), [{ type: "text", text: "[a picture was here: bill.jpg]" }]);
  const out = trim([msg("1", "user", [pic]), msg("2", "assistant", [{ type: "text", text: "ok" }]), msg("3", "user", [pic])]);
  assert.equal(out[0].parts[0].type, "text"); assert.equal(out[2].parts[0].type, "file");
  assert.match(readFileSync("app/api/chat/route.ts", "utf8"), /saveExchange\(threadId, \{ \.\.\.userMessage, parts: lighten\(userMessage\.parts\) \}/);
});

test("a question nobody answered is not sent back as if it had been", () => {
  const open = { type: "tool-cancel_calendar_event", state: "approval-requested", toolCallId: "a", input: {}, approval: { id: "x" } }, done = { type: "tool-list_tasks", state: "output-available", toolCallId: "b", input: {}, output: {} };
  const older = settle([msg("1", "assistant", [done, open]), msg("2", "user", [{ type: "text", text: "never mind" }])]);
  assert.deepEqual(older[0].parts.map((p) => p.type), ["tool-list_tasks"]);
  assert.equal(settle([msg("1", "user", []), msg("2", "assistant", [open])]).at(-1)!.parts.length, 1, "the one just answered stays");
});

test("anything that reaches outside waits for a yes, and what it makes can be undone", () => {
  const route = readFileSync("app/api/chat/route.ts", "utf8"), tools = readFileSync("core/tools/native.ts", "utf8") + readFileSync("core/tools/domain.ts", "utf8");
  assert.match(route, /toolApproval: Object\.fromEntries\(ASK_FIRST/);
  for (const name of ASK_FIRST) assert.match(tools, new RegExp(`\\b${name}: tool\\(`), name);
  assert.equal(undoOf("create_task", { ok: true, id: "a/b" })?.url, "/api/task/a%2Fb");
  assert.equal(undoOf("create_task", { ok: false, id: "a" }), null); assert.equal(undoOf("complete_task", { ok: true, id: "a" }), null); assert.equal(undoOf("log_expense", null), null);
});

test("every reply is given an id of its own, and both halves are saved over themselves", () => {
  assert.match(readFileSync("app/api/chat/route.ts", "utf8"), /generateMessageId: \(\) => crypto\.randomUUID\(\)/);
  const db = readFileSync("infrastructure/db/threads.ts", "utf8");
  assert.match(db, /upsert\(\{ id: user\.id[^\n]*ignoreDuplicates: true/); assert.match(db, /upsert\(\{ id: assistant\.id/);
});

test("every page has ways in, and they are short enough to press", () => {
  for (const p of ["/dashboard", "/health", "/budget", "/crowler", "/board/abc", "/nowhere"]) { const w = waysIn(p); assert.ok(w.length >= 3, p); for (const x of w) assert.ok(x.length < 60); }
});

test("a pinned chart goes first, once, and is gone when it is taken down", () => {
  const start = tidyYours(null), one = tidyYours(pinChart(start, "chart:steps.30.day"));
  assert.equal(one[0].id, "chart:steps.30.day"); assert.equal(one.length, start.length + 1); assert.equal(pinChart(one, "chart:steps.30.day"), one); assert.equal(pinChart(one, "chart:nonsense"), one);
  assert.equal(tidyYours(one.map((t) => (t.id.startsWith("chart:") ? { ...t, hidden: true } : t))).length, start.length);
  let many = start; for (const s of SERIES_IDS) many = pinChart(many, `chart:${s}.30.day`);
  assert.equal(tidyYours(many).filter((t) => t.id.startsWith("chart:")).length, 8);
  assert.deepEqual(tidyYours([{ id: "chart:steps.30.day" }]).slice(1), start, "a list of only charts still has his things under it");
});

test("a page beside the panel is asked about its own width", async () => {
  const { shifted } = await import("@/features/ask/narrow");
  assert.equal(shifted("(max-width: 1240px)"), "(max-width: 1640px)");
  assert.equal(shifted("(min-width: 900px) and (max-width: 1240px)"), "(min-width: 1300px) and (max-width: 1640px)");
  assert.equal(shifted("(pointer: coarse)"), "(pointer: coarse)");
});
