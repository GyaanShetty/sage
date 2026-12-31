import test from "node:test";
import assert from "node:assert/strict";
import { ahead, balance, burn, flowsOf, months, onDay, past, purse, readRupees, type Account, type Income, type Spend } from "@/core/money";
import { readCommand } from "@/lib/command";
import { readLog } from "@/core/day/log";

const TZ = "Asia/Kolkata", TODAY = "2026-12-31";
const bank = (o: Partial<Account> = {}): Account => ({ id: "b", name: "Savings", kind: "bank", value: 10_000, at: "2026-12-20T06:00:00Z", marks: [], main: true, ...o });
const spend = (date: string, amount: number, o: Partial<Spend> = {}): Spend => ({ date, amount, merchant: "Shop", recurring: false, ...o });
const income = (date: string, amount: number, o: Partial<Income> = {}): Income => ({ id: date, date, amount, from: "College", kind: "stipend", repeats: false, ...o });

test("a balance moves with what is logged after it was said, and not before", () => {
  const flows = flowsOf([bank()], [income("2026-12-22T06:00:00Z", 5000)], [spend("2026-12-19T06:00:00Z", 900), spend("2026-12-21T06:00:00Z", 400)], [], TODAY, TZ);
  assert.equal(balance(bank(), flows, TZ), 14_600);
});

test("a spend with only a day to it is already in a balance said that day", () => {
  assert.equal(balance(bank(), flowsOf([bank()], [], [spend("2026-12-20", 700)], [], TODAY, TZ), TZ), 10_000);
  assert.equal(balance(bank(), flowsOf([bank()], [], [spend("2026-12-21", 700)], [], TODAY, TZ), TZ), 9300);
});

test("moving money between accounts leaves the total alone", () => {
  const list = [bank(), bank({ id: "c", name: "Cash", kind: "cash", value: 500, main: false })];
  const p = purse(list, [], [], [{ at: "2026-12-25T06:00:00Z", amount: 2000, from: "b", to: "c" }], TODAY, TZ);
  assert.equal(p.total, 10_500);
  assert.deepEqual(p.accounts.map((a) => a.now), [8000, 2500]);
});

test("spending from an account that is gone comes out of the main one", () => {
  const flows = flowsOf([bank()], [], [spend("2026-12-25T06:00:00Z", 300, { account: "gone" })], [], TODAY, TZ);
  assert.equal(balance(bank(), flows, TZ), 9700);
});

test("the past is read off the balance said nearest before each day", () => {
  const a = bank({ marks: [{ at: "2026-12-10T06:00:00Z", v: 20_000 }, { at: "2026-12-20T06:00:00Z", v: 10_000 }] });
  const flows = flowsOf([a], [], [spend("2026-12-12T06:00:00Z", 1000), spend("2026-12-22T06:00:00Z", 500)], [], TODAY, TZ);
  assert.equal(onDay(a, flows, "2026-12-13", TZ), 19_000);
  assert.equal(onDay(a, flows, "2026-12-21", TZ), 10_000);
  assert.equal(onDay(a, flows, "2026-12-23", TZ), 9500);
  assert.equal(onDay(a, flows, "2026-12-09", TZ), 20_000);
  assert.equal(past([a], flows, TODAY, 90, TZ)[0].day, "2026-12-10", "no line before anything was written down");
});

test("no balance said is unknown, and never nought", () => {
  const p = purse([], [income("2026-12-05", 100)], [spend("2026-12-06", 40)], [], TODAY, TZ);
  assert.equal(p.total, null);
  assert.equal(p.ahead, null);
  assert.deepEqual([p.came, p.went], [100, 40]);
});

test("burn waits for a week of spending", () => {
  assert.equal(burn([spend("2026-12-29", 100)], TODAY, TZ), null);
  const b = burn([spend("2026-12-22", 1000), spend("2026-12-30", 1000)], TODAY, TZ)!;
  assert.equal(b.days, 10);
  assert.equal(b.daily, 200);
});

test("the line ahead takes bills on their day, puts regular income on its own, and says when it runs out", () => {
  const rows = [spend("2026-12-02", 300), spend("2026-12-05", 3000, { recurring: true, merchant: "Rent" })], b = burn(rows, TODAY, TZ)!;
  const a = ahead(5000, b, [income("2026-12-15", 1000, { repeats: true })], TODAY, 45, TZ), at = (d: string) => a.line.find((p) => p.day === d)!.v;
  assert.ok(at("2027-01-04") - at("2027-01-05") >= 3000);
  assert.ok(at("2027-01-15") > at("2027-01-14"));
  assert.ok(a.dry && a.dry > "2027-01-05");
});

test("a bill on the 31st still falls in February", () => {
  const b = burn([spend("2026-12-02", 1), spend("2026-12-31", 900, { recurring: true, merchant: "Card" })], TODAY, TZ)!;
  const a = ahead(50_000, b, [], TODAY, 65, TZ), v = (d: string) => a.line.find((p) => p.day === d)!.v;
  assert.ok(v("2027-02-27") - v("2027-02-28") >= 900);
});

test("months start where the log does, and never as a wall of one", () => {
  const m = months([income("2026-11-05", 100)], [spend("2026-12-05", 40)], TODAY, 12, TZ);
  assert.equal(m.length, 6);
  assert.deepEqual(m.slice(-2).map((x) => [x.month, x.in, x.out, x.partial]), [["2026-11", 100, 0, false], ["2026-12", 0, 40, true]]);
});

test("rupees are read as people write them", () => {
  for (const [raw, n] of [["₹1,20,000", 120_000], ["42k", 42_000], ["1.5 lakh", 150_000], [900, 900]] as const) assert.equal(readRupees(raw), n, String(raw));
  assert.equal(readRupees("a lot"), null);
});

test("what came in and what is there are read from a plain line", () => {
  const read = (t: string) => readCommand(t, TZ, new Date("2026-12-31T06:00:00Z"));
  assert.deepEqual(read("got 20,000 stipend"), { kind: "came", amount: 20_000, from: "Stipend", source: "stipend" });
  assert.deepEqual(read("received 5k from Dad"), { kind: "came", amount: 5000, from: "Dad", source: "other" });
  assert.deepEqual(read("salary 40000"), { kind: "came", amount: 40_000, from: "Salary", source: "salary" });
  assert.deepEqual(read("balance 42,000"), { kind: "holds", amount: 42_000, name: "" });
  assert.deepEqual(read("HDFC balance is 42000"), { kind: "holds", amount: 42_000, name: "HDFC" });
  assert.deepEqual(read("I have 1,800 in cash"), { kind: "holds", amount: 1800, name: "Cash" });
  for (const t of ["got 3 eggs", "got 3 from Riya", "I have 3 exams in January", "I have 2 classes in the morning", "earned a break"]) assert.ok(!["came", "holds"].includes(read(t)?.kind ?? ""), t);
});

test("the day box takes money in both directions", () => {
  assert.deepEqual(readLog("got 20,000 stipend, spent 240 on lunch", TZ).map((a) => a.kind), ["came", "spend"]);
});
