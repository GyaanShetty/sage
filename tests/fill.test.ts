import test from "node:test";
import assert from "node:assert/strict";
import { cleanValue, fillByRule, fillFrom, formAt, FORMS, guessForm, requestFor } from "@/core/fill";
import { isHow, unwrap } from "@/core/fill/write";
import { EASY, easeFrom, growOf } from "@/lib/ease";
import { dated, keepable, WARM } from "@/lib/warm";
import { shifted } from "@/features/ask/narrow";

const TZ = "Asia/Kolkata", NOW = new Date("2026-12-31T06:00:00Z");
const rule = (t: string, id?: string) => fillByRule(t, id, TZ, NOW);

test("every form can be saved, and says where it went", () => {
  for (const form of FORMS) {
    const v = Object.fromEntries(form.fields.map((x) => [x.key, x.type === "pick" ? x.options![0][0] : x.type === "date" || x.type === "when" ? "2027-01-05" : x.type === "yes" ? true : ["money", "number"].includes(x.type) ? 5 : "Word"]));
    const r = requestFor(form.id, v, (d, h) => `${d}T${String(h).padStart(2, "0")}:00:00Z`);
    assert.ok(r?.url.startsWith("/api/"), form.id);
    assert.ok(form.page.startsWith("/"), form.id);
    assert.ok(Object.values(r!.body).every((x) => x !== undefined), form.id);
  }
  assert.equal(requestFor("nothing", {}, (d) => d), null);
});

test("what the model sends back is held to the form", () => {
  const f = fillFrom("expense", [{ key: "amount", value: "₹1,240" }, { key: "merchant", value: "  Cafe   Noir " }, { key: "password", value: "x" }, { key: "date", value: "2026-02-31" }])!;
  assert.deepEqual(f.values, { amount: 1240, merchant: "Cafe Noir" });
  assert.equal(fillFrom("nothing", []), null);
  assert.equal(fillFrom("expense", [{ key: "amount", value: "null" }]), null);
});

test("a pick is one of the choices or nothing", () => {
  const kind = formAt("income")!.fields.find((x) => x.key === "kind")!;
  assert.equal(cleanValue(kind, "Stipend"), "stipend");
  assert.equal(cleanValue(kind, "lottery"), null);
});

test("without a model a plain sentence still fills the form", () => {
  assert.deepEqual(rule("10 Reliance at 2,900", "holding")!.values, { symbol: "RELIANCE", kind: "stock", qty: 10, avgCost: 2900 });
  assert.equal(rule("0.5 BTC at 50,00,000", "holding")!.values.kind, "crypto");
  assert.deepEqual(rule("Applied to Zerodha for a backend internship", "application")!.values, { company: "Zerodha", role: "backend internship" });
  const riya = rule("Riya every two weeks", "person")!.values;
  assert.deepEqual([riya.name, riya.every], ["Riya", 14]);
  const water = rule("Change the water filter every 3 months", "job")!.values;
  assert.deepEqual([water.name, water.every], ["Change the water filter", 90]);
  const spent = rule("spent 240 on lunch")!;
  assert.deepEqual([spent.form, spent.values.amount, spent.values.merchant], ["expense", 240, "Lunch"]);
  assert.deepEqual(rule("slept 7 hours, 9,200 steps, 68 kg", "body")!.values, { weightKg: 68, sleepHours: 7, steps: 9200 });
});

test("a spend is never dated ahead of today", () => {
  const v = rule("spent 100 on tea tomorrow")!.values;
  assert.ok(!v.date || String(v.date) <= "2026-12-31");
});

test("which form it is gets guessed from how it is said", () => {
  for (const [t, id] of [["got my stipend 20000", "income"], ["remind me to call Dad", "reminder"], ["HDFC balance 42000", "balance"], ["paid 400 for a cab", "expense"], ["DBMS exam on the 14th", "exam"]] as const) assert.equal(guessForm(t), id, t);
});

test("the wrapping comes off a rewrite and the writer's own quotes stay", () => {
  assert.equal(unwrap("```\nHello there\n```", "helo"), "Hello there");
  assert.equal(unwrap("Sure, here is the shorter one:\n\nMeet at 5.", "x"), "Meet at 5.");
  assert.equal(unwrap("“Meet at 5.”", "meet"), "Meet at 5.");
  assert.equal(unwrap("\"Go,\" she said, \"now\"", "\"go\" she said \"now\""), "\"Go,\" she said, \"now\"");
  assert.ok(isHow("fix") && !isHow("toString"));
});

test("a broken setting falls back to the plain page", () => {
  assert.deepEqual(easeFrom("{"), EASY);
  assert.deepEqual(easeFrom('{"size":"huge","contrast":"yes"}'), EASY);
  assert.equal(growOf(easeFrom('{"size":"xl"}')), 1.3);
});

test("bigger text moves a page's own width rules by as much", () => {
  assert.equal(shifted("(max-width: 900px)", 0, 1.3), "(max-width: 1170px)");
  assert.equal(shifted("(min-width: 600px) and (max-width: 900px)"), "(min-width: 1000px) and (max-width: 1300px)");
});

test("letters and keys are never left lying on the device", () => {
  for (const u of ["/api/mail", "/api/keys", "/api/auth/passkey", "/api/chat", "https://elsewhere.example/api/budget"]) assert.equal(keepable(u), false, u);
  assert.ok(keepable("/api/budget"));
  assert.ok(dated("/api/money") && !dated("/api/news"));
  for (const urls of Object.values(WARM)) for (const u of urls) assert.ok(keepable(u), u);
});

test("got an amount from somebody is money in, not a job to do", () => {
  const [f] = fillByRule("Got 1,234 from the cafe");
  assert.equal(f.form, "income");
  assert.equal(f.values.amount, 1234);
});
