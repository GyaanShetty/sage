import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readCommand } from "@/lib/command";
import { named } from "@/core/products";
import { reminds } from "@/core/registers-jobs";
import { spiral } from "@/lib/space";
import { assemble } from "@/features/reactor/use-telemetry";
import { LESSONS, lessonAt } from "@/core/school/course";
import type { Registers } from "@/core/registers";

const IST = "Asia/Kolkata", say = (s: string) => readCommand(s, IST);

test("a sale typed in the Core knows each from the lot", () => {
  assert.deepEqual(say("sold 3 desk lamps at 2,400"), { kind: "move", reason: "sale", qty: 3, price: 2400, text: "desk lamps" });
  assert.deepEqual(say("sold 3 desk lamps for ₹6000"), { kind: "move", reason: "sale", qty: 3, price: 2000, text: "desk lamps" });
  assert.deepEqual(say("sold desk lamp"), { kind: "move", reason: "sale", qty: 1, price: null, text: "desk lamp" });
  assert.deepEqual(say("restocked 20 desk lamps"), { kind: "move", reason: "restock", qty: 20, price: null, text: "desk lamps" });
  assert.deepEqual(say("counted 12 desk lamps"), { kind: "move", reason: "count", qty: 12, price: null, text: "desk lamps" });
  // A count of none is a real count, and dividing by it must not be tried.
  assert.deepEqual(say("counted 0 desk lamps for 10"), { kind: "move", reason: "count", qty: 0, price: 10, text: "desk lamps" });
});

test("bugs, watching, comparing and owning are read, and don't take over ordinary words", () => {
  assert.deepEqual(say("bug in sage: login page flashes"), { kind: "work", what: "issue", text: "sage: login page flashes" });
  assert.deepEqual(say("idea for sage a lock screen widget"), { kind: "work", what: "idea", text: "sage a lock screen widget" });
  assert.deepEqual(say("watch infy"), { kind: "watch", symbol: "INFY" });
  assert.deepEqual(say("compare tcs with infy"), { kind: "page", href: "/crowler?s=TCS&vs=INFY" });
  assert.deepEqual(say("I own a bicycle"), { kind: "page", href: "/assets?add=1&name=Bicycle" });
  for (const s of ["products", "vault", "learn", "stocks", "watch", "sold", "assets", "bug", "own", "watch the news tonight", "definitely", "defined benefit"]) assert.equal(say(s), null, s);
});

test("the new questions are told apart from the old ones", () => {
  const what = (s: string) => { const c = say(s); return c?.kind === "read" ? `${c.what}:${c.text}` : c?.kind ?? null; };
  assert.equal(what("teach me"), "teach:");
  assert.equal(what("teach me something"), "teach:");
  assert.equal(what("what should i learn next"), "teach:");
  assert.equal(what("teach me about options"), "teach:options");
  assert.equal(what("what does alpha mean?"), "teach:alpha");
  assert.equal(what("define p/e"), "teach:p/e");
  assert.equal(what("net worth"), "worth:");
  assert.equal(what("what's due"), "dates:");
  assert.equal(what("what expires soon?"), "dates:");
  assert.equal(what("my products"), "products:");
  assert.equal(what("what's down"), "products:");
  // And these still mean what they did.
  assert.equal(what("what next"), "next:");
  assert.equal(what("should i take the job"), "if:take the job");
  assert.equal(what("what's off"), "off:");
  assert.equal(what("about priya"), "about:priya");
});

test("a product is known by how a sentence starts", () => {
  const list = [{ name: "Desk lamp" }, { name: "Desk" }, { name: "Sage" }, { name: "Notes on options" }];
  assert.deepEqual(named(list, "desk lamps"), { of: list[0], rest: "" });
  assert.deepEqual(named(list, "desk is wobbly"), { of: list[1], rest: "is wobbly" });
  assert.deepEqual(named(list, "sage: login page flashes"), { of: list[2], rest: "login page flashes" });
  assert.deepEqual(named(list, "lamp"), { of: list[0], rest: "" });
  assert.equal(named(list, "chair"), null);
  assert.equal(named([{ name: "Red lamp" }, { name: "Blue lamp" }], "lamp"), null, "two could be meant, so neither is");
  assert.equal(named([], "lamp"), null);
});

test("an EMI is not announced a month ahead", () => {
  assert.ok(reminds({ what: "renews", days: 30 }) && reminds({ what: "renews", days: 7 }) && reminds({ what: "renews", days: 0 }));
  assert.ok(!reminds({ what: "renews", days: 12 }) && !reminds({ what: "renews", days: -1 }));
  assert.ok(!reminds({ what: "EMI", days: 7 }) && reminds({ what: "EMI", days: 1 }));
});

test("a spiral of any length is round and nobody shares a place", () => {
  for (const n of [1, 7, 400, 2981]) {
    const at = spiral(n), far = Math.max(...at.map(([x, z]) => Math.hypot(x, z)));
    assert.equal(at.length, n);
    assert.equal(new Set(at.map(String)).size, n);
    assert.ok(far <= Math.sqrt(n / Math.PI) + 1.5, `${n} reaches ${far}`);
    assert.ok(at.every(([x, z], i) => !i || Math.hypot(x, z) >= Math.hypot(...at[i - 1]) - 1e-9), "the first are nearest");
  }
});

const regs: Registers = {
  school: { learned: 5, total: 40, due: 2, days: 3, next: { id: "nifty", title: "What the Nifty is" }, account: null },
  vault: { net: 1810927, own: 2336152, owed: 525225, monthly: 21177, count: 3, past: [], dates: [
    { item: "a", name: "Activa", what: "service due", on: "2026-12-10", days: -17, late: true, say: "17 days ago" },
    { item: "b", name: "Flat", what: "EMI", on: "2027-01-05", days: 9, amount: 20000, late: false, say: "in 9 days" },
  ] },
  products: [{ id: "p", name: "Site audits", sort: "service", stage: "live", up: false, open: 1, now: null, stock: null, sold30: 0, flags: [{ text: "Not answering", late: true }] }],
};
test("the ring says what the vault, the products and the school have to say", () => {
  const t = assemble(null, null, null, null, null, null, null, null, regs);
  assert.deepEqual(t.readings["/assets"], { value: "₹18.1L" });
  assert.deepEqual(t.readings["/products"], { value: "1 down", late: true });
  assert.deepEqual(t.readings["/learn"], { value: "2 to revise" });
  const said = t.needs.map((n) => n.id);
  assert.ok(said.includes("date-a-service due") && said.includes("product-p") && said.includes("school"));
  assert.ok(!said.includes("date-b-EMI"), "an EMI nine days off is not a need");
  // Not arrived is not nought.
  assert.deepEqual(assemble(null, null, null, null, null, null, null, null, { school: null, vault: null, products: null }).readings, {});
});

test("every bench on the tools tab points at a lesson there is", () => {
  const src = readFileSync("features/school/benches.tsx", "utf8"), from = src.indexOf("export const TOOLS"), ids = [...src.slice(from).matchAll(/lesson: "([\w-]+)"/g)].map((m) => m[1]);
  assert.ok(from > 0 && ids.length >= 14, `${ids.length} tools`);
  for (const id of ids) assert.ok(lessonAt(id), id);
  assert.equal(new Set(LESSONS.map((l) => l.id)).size, LESSONS.length);
});

test("a time in a sentence reads as one", async () => {
  const { agoSaid } = await import("@/lib/ago"), now = Date.parse("2026-12-27T12:00:00Z");
  assert.equal(agoSaid("2026-12-27T11:59:50Z", now), "just now");
  assert.equal(agoSaid("2026-12-27T09:00:00Z", now), "3h ago");
  assert.equal(agoSaid(null, now), "never");
});

test("a lesson is found by what somebody would call it", async () => {
  const { lookUp } = await import("@/core/school/lookup"), { TERMS } = await import("@/core/school/glossary");
  assert.equal(lookUp("p/e").term?.w, "P/E", "not Capex, which also has a p and an e");
  assert.equal(lookUp("the stop loss").term?.w, "Stop-loss");
  assert.equal(lookUp("stop loss").lesson?.id, "stops");
  assert.deepEqual([lookUp("qwerty"), lookUp("  "), lookUp("???")], [{ term: undefined, lesson: undefined }, {}, {}]);
  for (const t of TERMS) assert.equal(lookUp(t.w).term?.w, t.w, t.w);
});
