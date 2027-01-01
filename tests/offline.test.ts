import test from "node:test";
import assert from "node:assert/strict";
import { noteEntry, type Entry } from "@/core/brain";
import { mdToDoc, docToMd, type Doc } from "@/core/brain/md";
import { about, answer, held, mergeSets, moved, squash, tasksWith, withOps, type Op } from "@/core/offline";
import { canon, mergeDocs, stamp } from "@/core/offline/merge";

const d = (md: string) => mdToDoc(md), md = (x: Doc) => docToMd(x).trim(), now = new Date("2027-01-01T10:00:00Z");
let n = 0; const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;
const hold = (m: string, u: string, b: Record<string, unknown> | null) => held(m, u, b, id, now, "2027-01-01");

test("a document has one stamp whatever order its keys came back in", () => {
  assert.equal(stamp({ type: "doc", attrs: { a: 1, b: null } }), stamp({ attrs: { a: 1 }, type: "doc" }));
  assert.notEqual(stamp(d("one")), stamp(d("one.")));
  assert.equal(canon([1, { b: 2, a: "x" }]), '[1,{"a":"x","b":2}]');
});

test("changes to different paragraphs both stay", () => {
  const base = d("First.\n\nSecond.\n\nThird.");
  assert.equal(md(mergeDocs(base, d("First, phone.\n\nSecond.\n\nThird."), d("First.\n\nSecond.\n\nThird.\n\nFourth, laptop."))), "First, phone.\n\nSecond.\n\nThird.\n\nFourth, laptop.");
  assert.equal(md(mergeDocs(base, d("First.\n\nThird."), base)), "First.\n\nThird.", "a deletion is a change too");
});

test("the same paragraph changed twice keeps both, and an edit beats a deletion", () => {
  const base = d("Meet at five.\n\nBring water.");
  const both = md(mergeDocs(base, d("Meet at six.\n\nBring water."), d("Meet at seven.\n\nBring water.")));
  assert.match(both, /six/); assert.match(both, /seven/);
  assert.match(md(mergeDocs(base, d("Bring water."), d("Meet at seven.\n\nBring water."))), /seven/);
  assert.equal(md(mergeDocs(d("Start"), d("Start and more"), d("Start and"))), "Start and more", "one is the other, typed further");
});

test("nothing anybody typed is ever lost, whatever was done to the note", () => {
  let seed = 7; const r = (k: number) => (seed = (seed * 48271) % 2147483647) % k;
  for (let run = 0; run < 300; run++) {
    const lines = Array.from({ length: 1 + r(6) }, (_, i) => `Line ${i}.`), side = (who: string) => { const l = [...lines], new_: string[] = []; for (let k = 0; k < 1 + r(3); k++) { const at = r(l.length + 1), w = `${who} ${run} ${k}.`; if (r(3) === 0 && l.length) l.splice(r(l.length), 1); else if (r(2)) { l.splice(at, 0, w); new_.push(w); } else if (at < l.length) { l[at] = w; new_.push(w); } } return { doc: d(l.join("\n\n")), typed: new_.filter((w) => l.includes(w)) }; };
    const a = side("phone"), b = side("laptop"), out = mergeDocs(d(lines.join("\n\n")), a.doc, b.doc), text = md(out);
    for (const w of [...a.typed, ...b.typed]) assert.ok(text.includes(w), `${w} went missing in run ${run}`);
    assert.equal(md(mergeDocs(a.doc, a.doc, out)), text, "sent again, it changes nothing");
  }
});

test("a list is put together by its items, and a ticked box stays ticked", () => {
  const out = md(mergeDocs(d("- [ ] Milk\n- [ ] Eggs"), d("- [x] Milk\n- [ ] Eggs"), d("- [ ] Milk\n- [ ] Eggs\n- [ ] Bread")));
  assert.match(out, /\[x\] Milk/); assert.match(out, /Bread/); assert.equal(out.match(/Milk/g)!.length, 1);
});

test("what can wait waits, and the rest doesn't", () => {
  const t = hold("POST", "/api/task", { title: "Call home" })!;
  assert.ok(t.body!.id); assert.equal(t.what, "Task: Call home");
  assert.equal(hold("POST", "/api/task", { title: "" }), null);
  assert.equal(hold("PATCH", `/api/task/${t.body!.id}`, { timer: "start" }), null, "a clock can't be started late");
  assert.equal(hold("PATCH", `/api/task/${t.body!.id}`, { status: "done" })!.body!.at, now.toISOString());
  assert.equal(hold("POST", "/api/brain", { op: "import", files: [] }), null);
  assert.equal(hold("POST", "/api/chat", { text: "hi" }), null);
  assert.equal(hold("POST", "/api/brain", { op: "today" })!.body!.day, "2027-01-01");
});

test("ten versions of one thing are one, in the place the first had", () => {
  const a = hold("PATCH", "/api/note/note-aaaa", { content: d("one"), was: d("zero") }) ?? { method: "PATCH", url: "/api/note/note-aaaa", body: { content: d("one"), was: d("zero") }, at: now.toISOString(), what: "A note" } as Op;
  const b: Op = { ...a, body: { content: d("two"), was: d("one") } }, { ops } = squash([a], b);
  assert.equal(ops.length, 1); assert.equal(md(ops[0].body!.content as Doc), "two"); assert.equal(md(ops[0].body!.was as Doc), "zero", "it still starts from what the server had");
  const t = hold("POST", "/api/task", { title: "A" })!, done = hold("PATCH", `/api/task/${t.body!.id}`, { status: "done" })!;
  assert.equal(squash([t], done).ops.length, 2, "made and then finished are two things");
  assert.equal(about(t), about(done));
});

test("the kept lists show what is waiting", () => {
  const t = hold("POST", "/api/task", { title: "New" })!, fin = hold("PATCH", "/api/task/task-0001", { status: "done" })!;
  const list = withOps("/api/task", { ok: true, data: [{ id: "task-0001", title: "Old", status: "todo", dueAt: null }] }, [t, fin]) as { data: { title: string }[] };
  assert.deepEqual(list.data.map((x) => x.title), ["New"]);
  assert.equal(tasksWith([{ id: "task-0001", title: "Old", status: "todo", dueAt: null }], [fin])[0].status, "done");
  const e = noteEntry({ id: "n1", title: "Plan", kind: "doc", content: d("x"), updatedAt: now.toISOString() }), add = hold("POST", "/api/brain", { op: "add", title: "Plan", md: "[[Gym]]" })!;
  const brain = (withOps("/api/brain", { ok: true, data: [e] }, [add]) as { data: Entry[] }).data;
  assert.equal(brain.length, 2); assert.notEqual(brain[0].title, "Plan", "two notes can't share a name"); assert.deepEqual(brain[0].links, ["Gym"]);
  assert.equal((answer(add, [e], null) as { data: { id: string } }).data.id, add.body!.id);
  const cards = withOps("/api/review", { ok: true, data: { due: 2, cards: [{ id: "c1" }, { id: "c2" }] } }, [hold("POST", "/api/review", { id: "c1", grade: 3 })!]) as { data: { due: number; cards: unknown[] } };
  assert.equal(cards.data.due, 1); assert.equal(cards.data.cards.length, 1);
});

test("today's note started twice is one note", () => {
  const o = hold("POST", "/api/brain", { op: "today" })!, was = String(o.body!.id), edit: Op = { method: "PATCH", url: `/api/note/${was}`, body: { content: d("x") }, at: o.at, what: "A note" };
  assert.deepEqual(moved([o, edit], was, "real-note-1").map(about), ["real-note-1", "real-note-1"]);
});

test("sets from two devices make one day, and one taken out stays out", () => {
  const s = (at: string) => ({ lift: "Squat", kg: 60, reps: 5, at: `2027-01-01T${at}:00.000Z` }) as never;
  assert.equal(mergeSets([s("10:00"), s("10:05")], ["2027-01-01T10:00:00.000Z"], [s("10:00"), s("10:10")]).length, 3);
  assert.equal(mergeSets([], ["2027-01-01T10:00:00.000Z"], [s("10:00")]).length, 0);
});
