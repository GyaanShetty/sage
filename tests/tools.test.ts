import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { fileName, loader, questions, rub, rubError, toCsv } from "@/core/data";
import { clock, Cutter, RATE, Slower, spoken, tidy } from "@/core/lecture";
import { docToMd, mdToDoc } from "@/core/brain/md";
import { FRAME, mayFetch, PYODIDE } from "@/features/python/inside";

test("only Python's own files are fetched for what runs in the box", () => {
  for (const ok of ["pyodide.asm.wasm", "numpy-2.4.6-cp314-cp314-pyodide_2026_0_wasm32.whl", "pyodide-lock.json"]) assert.ok(mayFetch(PYODIDE + ok), ok);
  for (const no of ["", "../../npm/evil.js", "a/b.js", "x.js?say=secret", "x#y", "..", "%2e%2e/x"]) assert.ok(!mayFetch(PYODIDE + no), no);
  for (const no of ["/api/expenses", "https://evil.example/", `https://evil.example/?u=${PYODIDE}`, PYODIDE.replace("https", "http") + "a.js"]) assert.ok(!mayFetch(no), no);
});

test("the box is closed: no connections of its own, and its code is whole", () => {
  assert.match(FRAME, /default-src 'none'/); assert.match(FRAME, /connect-src 'none'/); assert.doesNotMatch(FRAME, /allow-same-origin/);
  const script = /<script>([\s\S]*)<\/script>/.exec(FRAME)![1]; assert.doesNotMatch(script, /<\/?script/i);
  const worker = JSON.parse(/new Blob\(\[("(?:\\.|[^"\\])*")\]/.exec(script)![1]) as string;
  for (const code of [script, worker]) assert.equal(spawnSync(process.execPath, ["--check", "-"], { input: code }).status, 0);
});

test("nothing in a table is told, only what it looks like", () => {
  assert.equal(rub("UPI-SWIGGY 9876 ₹1,250.50"), "xxx-xxxxxx 9999 ₹9,999.99"); assert.equal(rub("गीता 12"), "xxxx 99");
  const e = rubError(`File "main.py", line 2\nValueError: could not convert string to float: 'RENT to Mr. Iyer 9812345678'\nKeyError: "Ms O\\"Neil"\nmodule 'pandas' has no attribute 'x'`);
  assert.doesNotMatch(e, /Iyer|98123|Neil|RENT/); assert.match(e, /main\.py/); assert.match(e, /'pandas'/);
});

test("questions come from the columns, and never from an account number", () => {
  const c = (name: string, type: string, distinct = 9) => ({ name, type, like: [], blank: 0, distinct });
  const q = questions([{ name: "a.csv", rows: 40, cols: [c("Date", "date"), c("Sr. No.", "number"), c("Narration", "text", 12), c("Withdrawal Amt.", "number")] }]);
  assert.ok(q.some((x) => /Withdrawal Amt\. by month/.test(x))); assert.ok(!q.some((x) => /Sr\. No/.test(x))); assert.ok(q.length <= 4); assert.deepEqual(questions([]), []);
});

test("files get names that are safe and their own", () => {
  assert.equal(fileName("../../etc/Statement (1).CSV", []), "_.._etc_Statement _1_.csv"); assert.equal(fileName("a.csv", ["a.csv", "a 2.csv"]), "a 3.csv"); assert.equal(fileName("", []), "table.csv");
  assert.equal(toCsv([{ a: 'x "y", z', b: 1 }, { b: null, c: "l\n2" }]), 'a,b,c\n"x ""y"", z",1,\n,,"l\n2"');
  assert.ok(loader(['a"b\\.csv']).startsWith('_FILES = ["a\\"b\\\\.csv"]'));
});

const voice = (sec: number, v = 0.3) => Float32Array.from({ length: Math.round(sec * RATE) }, (_, i) => v * Math.sin(i * 0.15)), hush = (sec: number) => voice(sec, 0.001);
const join = (...a: Float32Array[]) => { const o = new Float32Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
const cutUp = (pcm: Float32Array) => { const c = new Cutter(), out = []; for (let i = 0; i < pcm.length; i += 2000) out.push(...c.push(pcm.subarray(i, i + 2000))); const r = c.rest(); return r ? [...out, r] : out; };

test("a talk is cut at a breath, and every moment of it is kept in its place", () => {
  const p = cutUp(join(voice(12), hush(0.6), voice(13), hush(0.6), voice(5)));
  assert.equal(p.length, 3); assert.ok(Math.abs(p[1].at - 12.3) < 0.3, String(p[1].at)); assert.ok(Math.abs(p[2].at - 25.9) < 0.4, String(p[2].at));
  assert.equal(p.reduce((n, x) => n + x.pcm.length, 0), Math.round(31.2 * RATE));
});

test("someone who never stops is still cut in time, and silence is not sent", () => {
  const p = cutUp(voice(100)); assert.ok(p.every((x) => x.pcm.length <= 28 * RATE)); assert.ok(Math.abs(p.reduce((n, x) => n + x.pcm.length, 0) - 100 * RATE) < 2);
  assert.deepEqual(cutUp(hush(90)), []);
});

test("any microphone is brought to one rate without losing time", () => {
  for (const rate of [48_000, 44_100, 16_000]) { const s = new Slower(rate); let n = 0; for (let i = 0; i < 80; i++) n += s.push(new Float32Array(rate / 10)).length; assert.ok(Math.abs(n - 8 * RATE) <= 2, `${rate}: ${n}`); }
});

test("what Whisper makes up is thrown away", () => {
  for (const no of ["", " [BLANK_AUDIO]", "(music)", "Thank you.", "Thanks for watching!", "...", "♪♪"]) assert.equal(tidy(no), null, no);
  assert.equal(tidy(" Thank you for the question, it matters. "), "Thank you for the question, it matters."); assert.equal(tidy("so the heap so the heap so the heap so the heap so the heap is full"), "so the heap is full");
  assert.equal(tidy("it was very very good"), "it was very very good"); assert.equal(clock(3725), "1:02:05"); assert.equal(clock(65), "1:05");
});

test("the words keep their times, and a diagram survives being kept as a note", () => {
  const md = spoken([{ at: 0, text: "# Not a heading" }, { at: 40, text: "More." }, { at: 130, text: "1. Next" }]);
  assert.equal(md.split("\n\n").length, 2); assert.match(md, /^\*\*0:00\*\* \\# Not a heading More\./);
  const kept = docToMd(mdToDoc("Hello\n\n```mermaid\nflowchart LR\n  A[\"One\"] --> B\n```")); assert.match(kept, /```mermaid\nflowchart LR\n {2}A\["One"\] --> B\n```/);
});
