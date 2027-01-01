import { test } from "node:test";
import assert from "node:assert/strict";
import { aloud, MARK, mathsAloud, pieces, shield } from "@/core/maths";
import { docToMd, mdToDoc } from "@/core/brain/md";

const tex = (s: string) => pieces(s).filter((p) => p.tex !== undefined).map((p) => p.tex);

test("maths is found and money is left alone", () => {
  assert.deepEqual(tex("Euler: $e^{i\\pi}+1=0$, and \\(a_1\\) too"), ["e^{i\\pi}+1=0", "a_1"]);
  assert.deepEqual(tex("It was $5 and then $10."), []);
  assert.deepEqual(tex("Spent $5 on tea, $20 on books"), []);
  assert.deepEqual(tex("about $5 to my brother and CA$ 6"), []);
  assert.deepEqual(tex("US$5 or US$7"), []);
  assert.deepEqual(tex("solve $2x$, $2xy$ and $10$"), ["2x", "2xy", "10"]);
  assert.deepEqual(tex("half typed $x^2"), []);
  assert.deepEqual(tex("escaped \\$x$ here"), []);
  assert.equal(pieces("a $$x\n+y$$ b").find((p) => p.tex)?.block, true);
  const s = "one $a$ two $$b$$ three"; assert.equal(pieces(s).map((p) => p.text).join(""), s);
});

test("markdown never sees inside maths, and code stays code", () => {
  const out = shield("Let $a_1 + b_1$ be.\n\n$$\n\\frac{a}{b}\n$$\n\n```js\nconst x = `$a$`\n```\nand `$HOME$`");
  assert.ok(out.includes(`\`${MARK}a_1 + b_1\``)); assert.ok(out.includes("```math\n\\frac{a}{b}\n```"));
  assert.ok(out.includes("const x = `$a$`")); assert.ok(out.includes("`$HOME$`"));
  assert.ok(shield("still writing\n```py\nprint('$x$')").endsWith("print('$x$')"));
});

test("a note keeps its maths both ways", () => {
  const md = "Area is $\\pi r_1^2$ and _this_ is not maths.\n\n$$a*b*c$$\n";
  assert.equal(docToMd(mdToDoc(md)), md.replace("_this_", "*this*"));
  const many = mdToDoc("$$\nx = 1\n+ 2\n$$\nafter");
  assert.equal(many.content![0].content![0].text, "$$x = 1 + 2$$"); assert.equal(many.content!.length, 2);
  assert.equal(mdToDoc("$$\nnever closed").content!.length, 2);
  // The groups after it still mean what they did.
  const d = mdToDoc("`c` **b** ~~s~~ *i* [l](https://a.b)"); assert.deepEqual(d.content![0].content!.filter((x) => x.marks).map((x) => x.marks![0].type), ["code", "bold", "strike", "italic", "link"]);
});

test("maths is read out as a person would say it", () => {
  assert.equal(aloud("x^2 + \\frac{1}{2}"), "x squared plus 1 over 2");
  assert.equal(aloud("\\sqrt{x} \\leq 4"), "the square root of x at most 4");
  assert.equal(mathsAloud("So $E = mc^2$."), "So E equals mc squared.");
});
