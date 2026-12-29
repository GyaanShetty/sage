import assert from "node:assert/strict";
import fs from "node:fs";
import { test } from "node:test";
import { PLATES, plateAt, plateSrc, type Plate } from "@/components/plates";
import { STARTS, sketchOf, startBoard } from "@/core/board/starts";
import { readStatement } from "@/core/code/statement";
import { flattenStatement } from "@/infrastructure/integrations/leetcode";
import { forWandbox, readGo, readWandbox } from "@/infrastructure/exec/runner";
import { anchorPoint } from "@/core/board/types";
import { tint } from "@/core/code/tint";
import { spreadOf } from "@/core/crowler/spread";
import { FRONT, BACK } from "@/features/health/figure-data";
import { frontPage, papers, type Story } from "@/core/news/page";

test("every photograph is there, described, credited and light enough to load", () => {
  for (const [name, p] of Object.entries(PLATES)) {
    const file = `public${plateSrc(name as Plate).split("?")[0]}`;
    assert.ok(fs.existsSync(file), `${file} is missing`);
    assert.ok(fs.statSync(file).size < 420_000, `${file} is ${fs.statSync(file).size} bytes`);
    assert.ok(p.alt.length > 12 && p.credit.length > 6, `${name} needs words`);
  }
  for (let h = 0; h < 24; h++) assert.ok(PLATES[plateAt(h)], `hour ${h}`);
});

test("a story without a picture is a line, never a card with a hole in it", () => {
  const s = (n: number, source: string, image?: string): Story => ({ title: `Story ${n}`, link: `https://x/${n}`, source, published: n, image });
  const all = [s(1, "A"), s(2, "B", "b.jpg"), s(3, "A", "c.jpg"), s(4, "B"), s(5, "B", "d.jpg"), s(6, "A", "e.jpg"), s(7, "A", "f.jpg")];
  const p = frontPage(all);
  assert.equal(p.lead?.title, "Story 2");
  assert.deepEqual([p.beside.length, p.cards.length, p.lines.length, p.total], [3, 1, 2, 7]);
  assert.equal(frontPage(all, { bad: new Set(["b.jpg"]) }).lead?.title, "Story 3");
  assert.deepEqual(frontPage(all, { from: "B", find: "story 4" }).lines.map((x) => x.title), ["Story 4"]);
  assert.deepEqual(papers(all), [{ name: "A", n: 4 }, { name: "B", n: 3 }]);
});

test("a problem is cut into its parts and none of it is lost", () => {
  const parts = readStatement("Given an array, return two.\n \n\t\nDo it once.\n\nExample 1:\nInput: nums = [1,2]\nOutput: [0,1]\nExplanation: because\nit adds up\n\nConstraints:\n2 <= n\n-10^9 <= x");
  assert.deepEqual(parts.map((p) => p.kind), ["text", "text", "example", "limits"]);
  const ex = parts[2]; assert.ok(ex.kind === "example"); assert.deepEqual(ex.rows, [{ k: "Input", v: "nums = [1,2]" }, { k: "Output", v: "[0,1]" }, { k: "Explanation", v: "because\nit adds up" }]);
  const lim = parts[3]; assert.ok(lim.kind === "limits"); assert.deepEqual(lim.items, ["2 <= n", "-10^9 <= x"]);
  assert.deepEqual(readStatement("No headings at all"), [{ kind: "text", text: "No headings at all" }]);
});

test("colouring the code never changes a character of it", () => {
  for (const [code, lang] of [["def f(x):  # it's\n    return 'a\\'b' + \"\"\"x\ny\"\"\" + str(1_0.5)\n", "python3"], ["for(int i=0;i<n;i++){ /* open", "cpp"], ["let s = `a ${b}", "javascript"], ["", "rust"], ["'unclosed\nnext", "golang"]]) assert.equal(tint(code, lang).map((t) => t.s).join(""), code);
  assert.deepEqual(tint("return 1 # one", "python3").filter((t) => t.t).map((t) => t.t), ["word", "num", "note"]);
  assert.equal(tint("a # b", "cpp").some((t) => t.t === "note"), false, "a hash is not a comment in C++");
});

test("each company lands in the one per cent it moved", () => {
  const b = spreadOf([0.4, -0.4, 1, -1, 2.5, 20, -20, 0, NaN]);
  assert.equal(b.length, 16);
  assert.equal(b.reduce((a, x) => a + x.n, 0), 7, "the flat and the unknown are left out");
  assert.deepEqual([b[8].n, b[7].n, b[9].n, b[10].n, b[15].n, b[0].n], [1, 1 + 0, 1, 1, 1, 1]);
  assert.equal(b[6].n, 1, "minus one is the start of the second step down");
  assert.equal(b[8].say, "rose less than 1%"); assert.equal(b[0].say, "fell more than 7%");
});

test("every starting board is whole, and draws small", () => {
  for (const s of STARTS) {
    const doc = startBoard("Mine", s.id), ids = new Set(doc.nodes.map((n) => n.id));
    assert.equal(ids.size, doc.nodes.length);
    for (const e of doc.edges) for (const end of [e.from, e.to]) assert.ok("node" in end && ids.has(end.node), `${s.id} has a loose arrow`);
    const k = sketchOf(doc);
    if (s.id === "blank") assert.equal(k, null); else { assert.ok(k && k.boxes.length > 3 && k.lines.length === doc.edges.length); assert.ok(k.view.every(Number.isFinite)); }
  }
  assert.equal(startBoard("", "nonsense").nodes.length, 0);
});

test("the figure is drawable: every path has the right number of numbers", () => {
  const need: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };
  for (const [side, art] of [["front", FRONT], ["back", BACK]] as const) for (const [name, d] of Object.entries(art)) for (const [, c, rest] of d.matchAll(/([a-zA-Z])([^a-zA-Z]*)/g)) {
    const v = rest.match(/-?(?:\d+\.?\d*|\.\d+)/g) ?? [], n = need[c.toLowerCase()];
    assert.ok(n ? v.length > 0 && v.length % n === 0 : v.length === 0, `${side} ${name}: ${c} has ${v.length}`);
    if (c.toLowerCase() === "a") v.forEach((x, i) => { if (i % 7 === 3 || i % 7 === 4) assert.match(x, /^[01]$/, `${side} ${name} arc flag`); });
  }
});

test("a table in a problem reads across, not down", () => {
  const html = "<p>One</p>\n<table>\n<thead>\n<tr>\n<th>Node</th>\n<th>Score</th>\n</tr>\n</thead>\n<tbody>\n<tr>\n<td>0</td>\n<td>2 &times; 1</td>\n</tr>\n</tbody>\n</table>\n<p>Two</p>";
  assert.deepEqual(flattenStatement(html).split("\n").map((l) => l.trim()).filter(Boolean), ["One", "Node | Score", "0 | 2 x 1", "Two"]);
});

test("what a runner answers is read for what it means", () => {
  assert.deepEqual(readWandbox({ status: "0", program_output: "42\n", compiler_error: "warning: x" }), { ok: true, stdout: "42\n", stderr: "", code: 0, timedOut: false });
  assert.deepEqual(readWandbox({ status: "1", compiler_error: "prog.cc: no" }), { ok: false, stdout: "", stderr: "prog.cc: no", code: 1, timedOut: false });
  assert.deepEqual(readWandbox({ status: "1", program_error: "Traceback", compiler_error: "" }), { ok: false, stdout: "", stderr: "Traceback", code: 1, timedOut: false });
  assert.equal(readWandbox({ status: "", signal: "Killed", program_output: "x" }).timedOut, true);
  assert.deepEqual(readGo({ Errors: "", Events: [{ Message: "a", Kind: "stdout" }, { Message: "b", Kind: "stderr" }], Status: 2 }), { ok: false, stdout: "a", stderr: "b", code: 2, timedOut: false });
  assert.equal(readGo({ Errors: "./prog.go:3: undefined: x" }).stderr, "./prog.go:3: undefined: x");
  assert.equal(forWandbox("java", "public class Main {\n  public class In {}\n}\npublic final class B {}"), "class Main {\n  public class In {}\n}\nfinal class B {}");
  assert.equal(forWandbox("cpp", "public class A"), "public class A");
});

test("an arrow meets an ellipse on its edge", () => {
  const r = { x: 0, y: 0, w: 200, h: 100 }, p = anchorPoint({ ...r, kind: "ellipse" }, { x: 1000, y: 500 });
  assert.ok(Math.abs(((p.x - 100) / 100) ** 2 + ((p.y - 50) / 50) ** 2 - 1) < 1e-9);
  assert.equal(anchorPoint({ ...r, kind: "rect" }, { x: 1000, y: 50 }).x, 200);
});
