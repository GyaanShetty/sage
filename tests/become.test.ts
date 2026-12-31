import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { articleUrl, drawUrl, nameOf, planByRule, readArticles, readAsk, setAs, tidyPlan } from "@/core/picture";
import { tasteFrom } from "@/features/day/pictures";
import { keyOf } from "@/features/glyphs/shapes";
import { readCommand } from "@/lib/command";

test("asking for a picture is told from asking for a diagram, a chart or a page", () => {
  assert.equal(readAsk("draw a tiger"), "a tiger");
  assert.equal(readAsk("Show me a picture of the Taj Mahal."), "the Taj Mahal");
  assert.equal(readAsk("hey sage, turn into a black hole"), "a black hole");
  assert.equal(readAsk("become Saturn"), "Saturn");
  for (const no of ["draw a flowchart of login", "draw up a plan", "draw money from the bank", "show me my spending", "draw a graph of my sleep", "open budget", "draw"]) assert.equal(readAsk(no), null, no);
  assert.deepEqual(readCommand("draw a tiger", "Asia/Kolkata"), { kind: "become", what: "a tiger" });
  assert.notEqual(readCommand("show me my spending", "Asia/Kolkata")?.kind, "become");
});

test("its name is cut to what can be set as a word", () => {
  assert.equal(setAs("Tiger"), "Tiger");
  assert.equal(setAs("Taj Mahal"), "Taj Mahal");
  assert.equal(setAs("Quantum entanglement"), "Quantum");
  assert.equal(setAs("Electroencephalogram"), "Electroencep");
  assert.equal(nameOf("the great wave"), "Great wave");
});

test("a real person is only ever shown by a photograph of them", () => {
  assert.equal(tidyPlan("einstein", { name: "Albert Einstein", see: "x", article: "Albert Einstein", person: true, first: "draw" }).first, "photo");
  assert.equal(tidyPlan("a tiger", { name: "tiger", see: "a tiger's head", article: "Tiger", person: false }).first, "draw");
  assert.equal(planByRule("somebody").first, "photo", "with no model, nobody can say it isn't a person");
  assert.match(articleUrl("Ada Lovelace", true), /titles=Ada\+Lovelace/);
  assert.doesNotMatch(articleUrl("Ada Lovelace", true), /gsrsearch/);
  const src = readFileSync("features/glyphs/become.ts", "utf8");
  assert.match(src, /plan\.person \? \["photo"\]/);
});

test("what is asked goes out as a path and can't become anything else", () => {
  const u = new URL(drawUrl("a cat?seed=1&safe=false/../x' #", 7));
  assert.equal(u.hostname, "image.pollinations.ai");
  assert.equal(u.searchParams.get("safe"), "true");
  assert.equal(u.searchParams.get("private"), "true");
  assert.equal(u.searchParams.getAll("seed").length, 1);
  assert.equal(u.hash, "");
  assert.equal(new URL(articleUrl("x&origin=evil", true)).searchParams.get("origin"), "*");
  const src = readFileSync("features/glyphs/become.ts", "utf8");
  assert.match(src, /credentials: "omit", referrerPolicy: "no-referrer"/);
});

test("only free photographs from Wikipedia's own servers are used, best match first", () => {
  const page = (index: number, title: string, source?: string) => ({ index, title, fullurl: `https://en.wikipedia.org/wiki/${title}`, ...(source ? { thumbnail: { source } } : {}) });
  const got = readArticles({ query: { pages: [page(3, "C", "https://upload.wikimedia.org/c.jpg"), page(1, "A"), page(2, "B", "https://thumb.wikimedia.org/b.png"), page(4, "D", "https://evil.example/d.jpg"), page(5, "E", "https://upload.wikimedia.org/flag.svg.png")] } });
  assert.deepEqual(got.map((f) => f.title), ["B", "C"]);
  assert.deepEqual(readArticles({ error: {} }), []);
  assert.match(articleUrl("Tiger", false), /pilicense=free/);
});

test("the one that was picked is still picked after a reload", () => {
  assert.equal(tasteFrom(JSON.stringify({ pick: "asked:mj2k1x" })).pick, "asked:mj2k1x");
  assert.equal(tasteFrom(JSON.stringify({ pick: "asked:<b>" })).pick, null);
  assert.notEqual(keyOf({ id: "photo", photo: `data:${"a".repeat(80)}` }), keyOf({ id: "photo", photo: `data:${"b".repeat(80)}` }), "two of a length are not the same picture");
});
