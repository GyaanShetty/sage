import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backlinks, boardEntry, cleanFolder, freeTitle, joinFirst, linksIn, mentions, namesIn, noteEntry, passages, relink, seek, settle, tagsIn, titles, webOf } from "@/core/brain";
import { docToMd, mdToDoc } from "@/core/brain/md";
import { zip } from "@/core/brain/zip";
import { grow, readPaste } from "@/core/board/grow";
import { emptyBoard, intersects } from "@/core/board/types";

const note = (id: string, title: string, md: string, at = "2027-01-01T00:00:00Z", kind = "doc") => noteEntry({ id, title, kind, content: mdToDoc(md), updatedAt: at });

test("links and tags are read out of the words, and code is left alone", () => {
  assert.deepEqual(linksIn("See [[Deep Work]] and [[deep  work|that book]] and [[Plan#Next]]. Not [[ ]] or [x]."), ["Deep Work", "Plan"]);
  assert.deepEqual(tagsIn("#Book and #work/sage, not #1 or a#b or https://x.y/#frag or [[A#Head]]"), ["book", "work/sage"]);
  const e = note("a", "A", "#real\n\n```c\n#include <x> [[Nope]]\n```\n\nand `#no` here\n\n- [x] one\n- [ ] two");
  assert.deepEqual([e.tags, e.links, e.boxes], [["real"], [], [1, 2]]);
});

test("a note goes to Markdown and back without changing", () => {
  const md = "# One\n\nSome **bold**, *slanted*, ~~gone~~, `code` and [a site](https://x.y/z).\n\n- a\n    - deeper\n    - still\n- b\n\n3. third\n4. fourth\n\n- [x] done\n- [ ] not\n\n> said\n>\n> twice\n\n```js\nlet a = 1;\n\n- not a list\n```\n\n---\n\n[[A link]] stays, snake_case_too, 2 * 3 * 4.\n";
  assert.equal(docToMd(mdToDoc(md)), md);
  assert.equal(docToMd(mdToDoc("---\ntags: [book, 2024, to-read]\naliases: x\n---\nHi")), "#book #to-read\n\nHi\n");
  assert.equal(docToMd(mdToDoc("")), "\n");
});

const A = note("a", "Deep Work", "About focus. #book"), B = note("b", "Habits", "From [[deep work]], an idea.\nSecond line", "2027-01-02T00:00:00Z"), C = note("c", "Plan", "Read Deep Work again, then [[Someday]].");
const D = boardEntry({ ...emptyBoard("Wall"), id: "d", nodes: [{ id: "1", kind: "note", x: 0, y: 0, w: 1, h: 1, note: "a", text: "Deep Work" }, { id: "2", kind: "sticky", x: 0, y: 0, w: 1, h: 1, text: "see [[Habits]] #book" }] });
const all = [A, B, C, D];

test("what points at a note is found, with the line it does it in, and so is what only names it", () => {
  assert.deepEqual(backlinks(all, A).map((r) => [r.from.id, r.said]).sort(), [["b", "From [[deep work]], an idea."], ["d", ""]]);
  assert.deepEqual(mentions(all, A).map((r) => r.from.id), ["c"]);
  assert.deepEqual(mentions([A, note("x", "X", "deep workers")], A), []);
  const day = note("j", "Plan", "", "2028-01-01T00:00:00Z", "journal");
  assert.equal(titles([...all, day]).get("plan")?.id, "c", "a note beats a day of the same name");
});

test("the graph joins notes, boards, tags and what is not written yet", () => {
  const w = webOf(all), at = (id: string) => w.dots.findIndex((d) => d.id === id), has = (a: string, b: string) => w.ties.some(([x, y]) => (x === at(a) && y === at(b)) || (x === at(b) && y === at(a)));
  for (const [a, b] of [["b", "a"], ["d", "a"], ["d", "b"], ["a", "#book"], ["d", "#book"], ["c", "?someday"]]) assert.ok(has(a, b), `${a}-${b}`);
  assert.equal(w.dots.find((d) => d.id === "a")!.weight, 3);
  assert.deepEqual(webOf(all, { tags: false, missing: false }).dots.length, 4);
  assert.ok(!webOf(all, { round: "a" }).dots.some((d) => d.id === "c"), "what is nowhere near is left out");
  const s = settle(w.dots.length, w.ties, w.dots.map((d) => d.weight)); for (let i = 0; i < 400; i++) s.step();
  for (let i = 0; i < w.dots.length; i++) { assert.ok(Number.isFinite(s.x[i]) && Math.hypot(s.x[i], s.y[i]) < 1500); for (let j = 0; j < i; j++) assert.ok(Math.hypot(s.x[i] - s.x[j], s.y[i] - s.y[j]) > 12, "no two on top of each other"); }
  assert.equal(settle(0, []).heat, 1);
});

test("searching puts the title first, finds tags, and hands over the right passage", () => {
  assert.equal(seek(all, "deep work")[0].e.id, "a");
  assert.deepEqual(seek(all, "#book").map((x) => x.e.id).sort(), ["a", "d"]);
  assert.deepEqual(seek(all, "zzz"), []);
  const long = note("l", "Long", [...Array(80)].map((_, i) => (i === 60 ? "The wifi router lives behind the bookcase" : `Filler line number ${i} about nothing`)).join("\n\n"));
  const p = passages([...all, long], "where is the router?")[0];
  assert.ok(p.text.includes("behind the bookcase") && p.text.length < 2300);
});

test("a rename carries its links, and names stay apart", () => {
  const r = relink(mdToDoc("[[deep work]] [[Deep Work|it]] [[Deep Work#a]] [[Deeper]]"), "Deep Work", "Focus");
  assert.deepEqual([r.n, docToMd(r.doc)], [3, "[[Focus]] [[Focus|it]] [[Focus#a]] [[Deeper]]\n"]);
  assert.equal(freeTitle([{ title: "untitled" }, { title: "Untitled 2" }], "Untitled"), "Untitled 3");
  assert.equal(cleanFolder("/../A//B [x]/"), "A/B x");
});

test("the zip opens with somebody else's program", () => {
  const f = join(mkdtempSync(join(tmpdir(), "z-")), "a.zip");
  writeFileSync(f, zip([{ path: "A/Café.md", text: "héllo\n" }, { path: "b.md", text: "" }]));
  const out = execFileSync("python3", ["-I", "-c", "import zipfile,sys;z=zipfile.ZipFile(sys.argv[1]);assert z.testzip() is None;print('|'.join(z.namelist()),z.read('A/Café.md').decode())", f], { encoding: "utf8", env: { ...process.env, PYTHONIOENCODING: "utf8" } });
  assert.equal(out.trim(), "A/Café.md|b.md héllo");
});

test("a thought grows to the right, joined, and never lands on another", () => {
  const doc = { ...emptyBoard("x"), nodes: [{ id: "a", kind: "sticky" as const, x: 0, y: 0, w: 180, h: 130 }] };
  let d = doc as typeof doc & { edges: ReturnType<typeof grow> extends infer G ? NonNullable<G> extends { edges: infer E } ? E : never : never };
  for (let i = 0; i < 6; i++) { const g = grow(d, "a", "child")!; assert.ok(!d.nodes.some((n) => intersects(n, g.node))); assert.equal(g.edges.length, 1); d = { ...d, nodes: [...d.nodes, g.node as never], edges: [...d.edges, ...g.edges] }; }
  const sib = grow(d, d.nodes[1].id, "next")!;
  assert.deepEqual(sib.edges[0].from, { node: "a" }, "the next one hangs from the same parent");
  assert.equal(grow(d, "a", "next")!.edges.length, 0);
  assert.deepEqual(readPaste("https://a.b/c\nhttps://d.e"), [{ url: "https://a.b/c" }, { url: "https://d.e" }]);
  assert.deepEqual(readPaste("one\nstill one\n\ntwo"), [{ text: "one\nstill one" }, { text: "two" }]);
});

test("a note named in passing is offered as a link, and joined where it was said", () => {
  const e = note("z", "Z", "I read deep work, and [[Habits]] too.\n\n`Deep Work` in code");
  assert.deepEqual(namesIn([A, B, C, D, e], e).map((x) => x.id), ["a"]);
  const once = joinFirst(mdToDoc("`Deep Work` and [[deep work]] then deep work and deep work"), "Deep Work");
  assert.equal(once.done, true);
  assert.equal(docToMd(once.doc), "`Deep Work` and [[deep work]] then [[Deep Work|deep work]] and deep work\n");
  assert.equal(joinFirst(mdToDoc("nothing, or deepwork"), "Deep Work").done, false);
});
