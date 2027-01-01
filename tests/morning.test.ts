import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { asNote, leftOf, moveStep, newRun, STEPS, streakOf, tidyRun, tidySetup } from "@/core/morning";
import { asJson, harness, readCases, readChecks, readInput, type Case } from "@/core/code/cases";
import { readStatement } from "@/core/code/statement";
import { nextOn, PATH, PATH_SIZE, solvedOf } from "@/core/code/path";

test("the morning keeps its order, and a new step waits to be asked for", () => {
  assert.deepEqual(tidySetup(null).map((p) => [p.id, p.on]), STEPS.map((s) => [s.id, true]));
  const t = tidySetup([{ id: "code", min: 999, on: true }, { id: "code" }, { id: "nope" }, { id: "mail", on: false }]);
  assert.deepEqual([t[0], t[1].on, t.length, t.slice(2).every((p) => !p.on)], [{ id: "code", min: 120, on: true }, false, STEPS.length, true]);
  assert.ok(tidySetup(STEPS.map((s) => ({ id: s.id, on: false })))[0].on, "never an empty morning");
  assert.deepEqual(moveStep(t, "mail", -1).slice(0, 2).map((p) => p.id), ["mail", "code"]);
  assert.equal(moveStep(t, "code", -1), t);
});

test("a run takes one change at a time", () => {
  let r = newRun("2027-01-01");
  r = tidyRun(r, { finish: "mail", spent: { id: "mail", sec: 90 }, began: "2027-01-01T01:00:00Z" });
  r = tidyRun(r, { finish: "mail", spent: { id: "mail", sec: 30 }, began: "2027-01-01T05:00:00Z", top: [{ text: " A " }, { text: "" }, { text: "B" }, { text: "C" }, { text: "D" }] });
  assert.deepEqual([r.done, r.spent.mail, r.began, r.top.map((t) => t.text)], [["mail"], 120, "2027-01-01T01:00:00Z", ["A", "B", "C"]]);
  assert.equal(tidyRun(r, { spent: { id: "mail", sec: 80_000 } }).spent.mail, 3720, "left open overnight is not a long read");
  assert.equal(leftOf([{ id: "mail", min: 5, on: true }, { id: "code", min: 10, on: true }, { id: "body", min: 5, on: false }], r), 600);
  assert.match(asNote({ ...r, words: ["", "Rain"] }), /1 step in 2 minutes[\s\S]*- \[ \] A[\s\S]*mind\?\*\*\nRain/);
  assert.deepEqual([streakOf(["2026-12-31", "2026-12-30"], "2027-01-01"), streakOf(["2026-12-30"], "2027-01-01"), streakOf(["2027-01-01"], "2027-01-01")], [2, 0, 1]);
});

const S = readStatement("Given things.\n\nExample 1:\nInput: nums = [2,7,11,15], target = 9\nOutput: [0,1]\nExplanation: so.\n\nExample 2:\nInput: nums = [3,3], target = 6\nOutput: [0,1]\n\nConstraints:\n2 <= n");
test("the examples are read as they are written", () => {
  const c = readCases(S);
  assert.deepEqual(c.map((x) => [x.args.map((a) => `${a.name}=${a.json}`).join(";"), x.want]), [["nums=[2,7,11,15];target=9", "[0,1]"], ["nums=[3,3];target=6", "[0,1]"]]);
  assert.deepEqual(readInput('s = "a,b", k = -1')?.map((a) => a.json), ['"a,b"', "-1"]);
  assert.equal(asJson("True"), "true"); assert.equal(asJson("['a','b']"), '["a","b"]'); assert.equal(asJson("2.00000"), "2"); assert.equal(asJson("oops("), null);
  assert.equal(harness("rust", "fn x(){}", c), null);
});

const run = (lang: string, src: string) => (lang === "python3" ? execFileSync("python3", ["-I", "-c", src], { encoding: "utf8" }) : execFileSync("node", ["-e", src], { encoding: "utf8" }));
const check = (lang: string, code: string, cases: Case[]) => readChecks(run(lang, harness(lang, code, cases)!), cases).checks;
const one = (input: string, want: string): Case => ({ args: readInput(input)!, want });

test("an answer is run against them: right, wrong, broken, out of order", () => {
  const c = readCases(S);
  const good = check("python3", "class Solution:\n    def help(self, a): return a\n    def twoSum(self, nums: List[int], target: int) -> List[int]:\n        print('hi')\n        d = {}\n        for i, n in enumerate(nums):\n            if target - n in d: return [d[target-n], i]\n            d[n] = i\n", c);
  assert.deepEqual(good.map((x) => [x!.pass, x!.said]), [[true, "hi\n"], [true, "hi\n"]]);
  const bad = check("python3", "class Solution:\n    def twoSum(self, nums, target):\n        if target == 6: return [1, 0]\n        return 1 / 0\n", c);
  assert.equal(bad[0]!.pass, false); assert.match(bad[0]!.err!, /ZeroDivision/); assert.deepEqual([bad[1]!.pass, bad[1]!.loose], [true, true]);
  const js = check("javascript", "/**\n * @param {number[]} nums\n * @param {number} target\n * @return {number[]}\n */\nvar twoSum = function(nums, target) { console.log('x'); return target === 9 ? [0,1] : [5]; };", c);
  assert.deepEqual(js.map((x) => x!.pass), [true, false]); assert.equal(js[1]!.got, "[5]");
});

test("lists, trees and answers written in place come back as the problem writes them", () => {
  const rev = "class Solution:\n    def reverseList(self, head: Optional[ListNode]) -> Optional[ListNode]:\n        p = None\n        while head: head.next, p, head = p, head, head.next\n        return p\n";
  assert.deepEqual(check("python3", rev, [one("head = [1,2,3]", "[3,2,1]"), one("head = []", "[]")]).map((x) => x!.pass), [true, true]);
  assert.equal(check("python3", "class Solution:\n    def invertTree(self, root: Optional[TreeNode]) -> Optional[TreeNode]:\n        if root: root.left, root.right = self.invertTree(root.right), self.invertTree(root.left)\n        return root\n", [one("root = [4,2,7,1,null,6]", "[4,7,2,null,6,null,1]")])[0]!.pass, true);
  assert.equal(check("python3", "class Solution:\n    def mergeKLists(self, lists: List[Optional[ListNode]]) -> Optional[ListNode]:\n        v = []\n        for l in lists:\n            while l: v.append(l.val); l = l.next\n        d = ListNode(); c = d\n        for x in sorted(v): c.next = ListNode(x); c = c.next\n        return d.next\n", [one("lists = [[1,4],[1,3]]", "[1,1,3,4]")])[0]!.pass, true);
  assert.equal(check("python3", "class Solution:\n    def rotate(self, matrix: List[List[int]]) -> None:\n        matrix[:] = [list(r) for r in zip(*matrix[::-1])]\n", [one("matrix = [[1,2],[3,4]]", "[[3,1],[4,2]]")])[0]!.pass, true);
  const js = "/**\n * @param {ListNode} head\n * @return {ListNode}\n */\nvar reverseList = function(head) { let p = null; while (head) { const n = head.next; head.next = p; p = head; head = n; } return p; };";
  assert.deepEqual(check("javascript", js, [one("head = [1,2]", "[2,1]"), one("head = []", "[]")]).map((x) => x!.pass), [true, true]);
  assert.equal(check("javascript", "/**\n * @param {number[]} nums\n * @return {void} Do not return anything\n */\nvar go = function(nums) { nums.reverse(); };", [one("nums = [1,2]", "[2,1]")])[0]!.pass, true);
});

test("the path has no problem twice, and one solved comes round again", () => {
  const slugs = PATH.flatMap((p) => p.all.map((x) => x[0]));
  assert.equal(new Set(slugs).size, slugs.length); assert.equal(slugs.length, PATH_SIZE); assert.ok(slugs.every((s) => /^[a-z0-9-]+$/.test(s)));
  const a = (slug: string, at: string, more = {}) => ({ id: at, slug, title: slug, language: "python3", at, ran: true, helpUsed: [], ...more });
  const s = solvedOf([a("two-sum", "2027-01-01T00:00:00.000Z"), a("two-sum", "2027-01-05T00:00:00.000Z"), a("3sum", "2027-01-01T00:00:00.000Z", { passed: false }), a("jump-game", "2027-01-01T00:00:00.000Z", { helpUsed: ["solution"] })]);
  assert.deepEqual(s.map((x) => [x.slug, x.times, x.again.slice(0, 10)]), [["two-sum", 2, "2027-01-15"], ["jump-game", 1, "2027-01-03"]]);
  assert.equal(nextOn(new Set(["contains-duplicate"]))?.slug, "valid-anagram");
  assert.equal(nextOn(new Set(slugs)), null);
});
