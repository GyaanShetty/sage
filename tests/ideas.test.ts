import test from "node:test";
import assert from "node:assert/strict";
import { answered, cardsOf, find, ideaBy, IDEAS, levelOf, noteOf, ofTheDay, PATHS, round, subjects, type States } from "@/core/ideas";
import { FIGURES, grown, posterior, type Figure } from "@/core/ideas/figures";

test("every idea is whole, and everything it points at is there", () => {
  const ids = IDEAS.map((i) => i.id);
  assert.equal(new Set(ids).size, ids.length); assert.ok(ids.length >= 450);
  for (const d of subjects) assert.ok(IDEAS.filter((i) => i.d === d).length >= 14, d);
  for (const i of IDEAS) {
    for (const k of ["name", "gist", "how", "eg", "use", "trap", "ask"] as const) assert.ok(i[k].length > (k === "name" ? 2 : 20), `${i.id}.${k}`);
    assert.ok(i.gist.length <= 120, `${i.id} says its point in ${i.gist.length}`);
    for (const r of i.rel) assert.ok(ideaBy(r) && r !== i.id, `${i.id} points at ${r}`);
    assert.ok(!i.ask.toLowerCase().includes(i.name.toLowerCase()), `${i.id} gives itself away`);
    assert.equal(new Set(i.rel).size, i.rel.length, `${i.id} points at one twice`); for (const p of PATHS) assert.ok(!(subjects as string[]).includes(p.id));
    assert.equal(!!i.ev.ref, !!i.ev.doi, i.id); if (i.ev.doi) assert.match(i.ev.doi, /^10\.\d{4,}\/\S+$/);
    if (i.ev.grade === "disputed") assert.ok(i.ev.note, `${i.id} is disputed and doesn't say why`);
    if (i.fig) assert.ok(FIGURES[i.fig]);
  }
  for (const p of PATHS) for (const id of p.ids) assert.ok(ideaBy(id), `${p.id}: ${id}`);
});
test("known takes two different days, and a miss takes it back", () => {
  const a = answered(undefined, true, "2027-01-01"), same = answered(a, true, "2027-01-01"), b = answered(same, true, "2027-01-03");
  assert.equal(levelOf(undefined), "new"); assert.equal(levelOf(a), "read"); assert.equal(levelOf(same), "read"); assert.equal(levelOf(b), "known");
  assert.equal(levelOf(answered(b, false, "2027-01-04")), "read");
});
test("the idea of the day stays put once it is read, and is new tomorrow", () => {
  const one = ofTheDay({}, "2027-01-01"), s: States = { [one.id]: { right: 0, read: "2027-01-01T06:00:00Z" } };
  assert.equal(ofTheDay(s, "2027-01-01").id, one.id); assert.notEqual(ofTheDay(s, "2027-01-02").id, one.id);
  const all = Object.fromEntries(IDEAS.map((i) => [i.id, { right: 2, read: "2026-01-01T00:00:00Z" }])); assert.ok(ofTheDay(all, "2027-01-01"));
});
test("a round asks what you have read first and never offers two right answers", () => {
  const s: States = { moat: { right: 0, read: "2026-12-30T00:00:00Z" }, inversion: { right: 2, day: "2026-12-01" }, protein: { right: 2, day: "2026-12-31" } }, q = round(s, "x", 6, IDEAS, "2027-01-01");
  assert.equal(q.length, 6); assert.equal(q[0].idea.id, "moat"); assert.equal(q[1].idea.id, "inversion"); assert.ok(!q.some((x) => x.idea.id === "protein"));
  for (let n = 0; n < 40; n++) for (const x of round({}, `seed${n}`, 8)) {
    assert.equal(x.options.length, 4); assert.equal(new Set(x.options.map((o) => o.id)).size, 4); assert.ok(x.options.includes(x.idea));
    for (const o of x.options) if (o !== x.idea) assert.ok(!x.idea.rel.includes(o.id) && !o.rel.includes(x.idea.id));
  }
  const spot = [0, 0, 0, 0]; for (let n = 0; n < 200; n++) { const x = round({}, `s${n}`, 1)[0]; spot[x.options.indexOf(x.idea)]++; } assert.ok(Math.min(...spot) > 25, `the answer isn't always in one place: ${spot}`);
});
test("finding, cards and notes", () => {
  assert.equal(find("sunk", IDEAS)[0].id, "sunk-cost"); assert.ok(find("metro late", IDEAS).some((i) => i.id === "attribution-error")); assert.equal(find("zzz", IDEAS).length, 0);
  const i = ideaBy("moat")!; assert.equal(cardsOf(i).length, 2); assert.ok(!cardsOf(i)[1].front.includes("Moat")); assert.match(noteOf(i), /\/ideas\?i=moat/);
});
test("the drawings are right, and stay on their paper", () => {
  assert.equal(Math.round(posterior(0.01, 0.95) * 100), 16); assert.equal(Math.round(grown(1e5, 0.1, 10) / 1000), 259); assert.equal(Math.round(grown(1e5, 0.1, 30) / 1e5), 17);
  for (const [id, p] of Object.entries(FIGURES) as [Figure, (typeof FIGURES)[Figure]][]) for (let k = p.knob.min; k <= p.knob.max + 1e-9; k += p.knob.step) {
    assert.ok(p.said(k).length > 10); const m = p.mark?.(k); if (m != null) assert.ok(m >= 0 && m <= 1, `${id} ${k}`);
    for (let x = 0; x <= 1; x += 0.05) assert.ok(Number.isFinite(p.lines[0].f(x, k)), `${id} at ${x}`);
  }
  const d = FIGURES.demand; for (const k of [-3, 0, 3]) { const m = d.mark!(k)!; assert.ok(Math.abs(d.lines[0].f(m, k) - d.lines[1].f(m, k)) < 0.01, "the mark is where they cross"); }
  const o = FIGURES.recover.lines[0].f; assert.ok(o(1, 3) > o(1, 1) && o(1, 3) > 1, "resting beats not resting");
});
