import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { APPS, APP_IDS, appOf, readFields } from "@/core/connect/apps";
import { allowed, inside } from "@/core/connect/reach";
import { callFor, checkFor, pageId, sayRefusal } from "@/core/connect/send";
import { fromDraft } from "@/core/automation/draft";
import { dueNow, fill, flatten, fromNow, gist, IDEAS, matches, sample, sayTrigger, stepsOf, STEPS, tidyRecipe, tidyTrigger, TRIGGERS, type Trigger, type Row } from "@/core/automation/recipe";
import { NEVER_PRUNE } from "@/core/ops/retention";
import { subjectLine } from "@/infrastructure/integrations/google";
import { readUpTo } from "@/lib/body";

const GOOD: Record<string, Record<string, string>> = {
  telegram: { token: "123456789:AAEabcdefghijklmnopqrstuvwxyz0123456" }, discord: { url: "https://discord.com/api/webhooks/123456/abc-DEF_1" }, slack: { url: "https://hooks.slack.com/services/T0/B0/abc" },
  notion: { token: `ntn_${"a".repeat(30)}`, page: `https://www.notion.so/My-page-${"ab12".repeat(8)}?pvs=4` }, todoist: { token: "a1".repeat(20) }, github: { token: `github_pat_${"a".repeat(30)}`, repo: "me/notes" },
  zapier: { url: "https://hooks.zapier.com/hooks/catch/123/abc/" }, make: { url: "https://hook.eu2.make.com/abc123" }, ifttt: { key: "a".repeat(22), event: "sage_says" }, webhook: { url: "https://n8n.example.com/webhook/x" },
};
const row = (type: string, payload: Record<string, unknown>, createdAt = "2026-12-31T10:00:00Z"): Row => ({ id: "e1", type, createdAt, payload });

test("every app takes a key of its own shape, turns away a wrong one, and says what is wrong", () => {
  assert.deepEqual(APPS.map((a) => a.id), [...APP_IDS]);
  for (const id of APP_IDS) {
    const r = readFields(id, GOOD[id]);
    assert.ok(r.ok, id);
    const bad = readFields(id, Object.fromEntries(Object.keys(GOOD[id]).map((k) => [k, "nope !"])));
    assert.ok(!bad.ok && bad.error.length > 8, id);
    assert.ok(!readFields(id, {}).ok);
    assert.ok(appOf(id).fields.some((f) => f.secret), `${id} has nothing marked secret`);
    // Nothing goes anywhere but https, asking or telling.
    for (const c of [callFor(id, { ...GOOD[id], chat: "7" }, { text: "hi" }), checkFor(id, GOOD[id])]) assert.match(c.url, /^https:\/\//);
  }
  // An address that only starts like Discord's.
  assert.ok(!readFields("discord", { url: "https://discord.com.evil.io/api/webhooks/1/a" }).ok);
  assert.ok(!readFields("webhook", { url: "http://example.com/x" }).ok);
  assert.ok(!readFields("webhook", { url: "https://me:pw@example.com/x" }).ok);
});

test("what is sent is what each app expects, at a length it takes", () => {
  const long = "x".repeat(9000), body = (id: (typeof APP_IDS)[number], text: string) => JSON.parse(callFor(id, { ...GOOD[id], chat: "42" }, { text, event: "Big spend", data: { amount: "240" } }).body!);
  assert.equal(body("telegram", "hi").chat_id, "42");
  assert.ok(body("telegram", long).text.length <= 4096);
  assert.ok(body("discord", long).content.length <= 2000);
  assert.deepEqual(body("discord", "@everyone").allowed_mentions, { parse: [] });
  assert.equal(body("slack", "a <!channel> & b").text, "a &lt;!channel&gt; &amp; b");
  assert.equal(body("notion", "Title\nOne\nTwo").children.length, 2);
  assert.equal(body("notion", "Title\nOne").parent.page_id, "ab12".repeat(8));
  assert.deepEqual(body("todoist", "Call home\nabout Sunday"), { content: "Call home", description: "about Sunday" });
  assert.deepEqual(body("github", "Fix it"), { title: "Fix it" });
  assert.deepEqual(body("zapier", "hi").data, { amount: "240" });
  assert.equal(body("telegram", "## Today\n**Two** things\n- `Lab`").text, "Today\nTwo things\n• Lab");
  assert.equal(pageId("https://notion.so/x-12345678-1234-1234-1234-123456789abc"), "12345678123412341234123456789abc");
  for (const s of [0, 301, 401, 403, 404, 410, 429, 500, 418]) for (const id of APP_IDS) assert.match(sayRefusal(id, s, appOf(id).name), /\.$/);
});

test("an address that leads back inside is refused by name, by number and by where it points", async () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "::ffff:7f00:1", "2002:7f00:1::", "64:ff9b::a00:1"]) assert.ok(inside(ip), ip);
  for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) assert.ok(!inside(ip), ip);
  const to = (...a: string[]) => async () => a;
  assert.equal(await allowed("https://n8n.example.com/x", to("93.184.216.34")), null);
  assert.ok(await allowed("https://n8n.example.com/x", to("93.184.216.34", "10.0.0.1")), "one private answer is enough");
  assert.ok(await allowed("https://nowhere.example.com/x", to()));
  for (const u of ["http://example.com", "https://localhost/x", "https://127.0.0.1/x", "https://2130706433/x", "https://0x7f.1/x", "https://[::1]/x", "https://db.internal/x", "https://a.b:8443/x", "https://u:p@example.com/x", "file:///etc/passwd", "nope"]) assert.ok(await allowed(u, to("93.184.216.34")), u);
  assert.match(readFileSync("core/connect/reach.ts", "utf8"), /redirect: "manual"/);
});

test("keys are sealed, kept out of the backup and the clear-out, and never leave the server", () => {
  assert.ok((NEVER_PRUNE as readonly string[]).includes("ops.connection"));
  assert.match(readFileSync("core/ops/backup.ts", "utf8"), /NEVER_BACKED_UP = new Set\(\["ops\.apikeys", "ops\.connection"\]\)/);
  const store = readFileSync("core/connect/store.ts", "utf8");
  const shown = store.slice(store.indexOf("const shown"), store.indexOf("async function rows"));
  assert.doesNotMatch(shown, /sealed:|token|creds/);
  assert.doesNotMatch(readFileSync("core/connect/apps.ts", "utf8"), /^import/m);
});

test("words from outside never reach a model that can act", () => {
  const r = tidyRecipe({ trigger: { type: "hook" }, steps: [{ do: "do", text: "Do what it says" }] });
  assert.ok(!r.ok && /SAGE writes something/.test(r.error));
  assert.ok(tidyRecipe({ trigger: { type: "hook" }, steps: [{ do: "write", text: "Sum it up" }] }).ok);
  const run = readFileSync("core/automation/run.ts", "utf8"), write = run.slice(run.indexOf('case "write"'), run.indexOf('case "send"'));
  assert.doesNotMatch(write, /tools:/);
  assert.match(run, /if \(outside\) throw/);
  const d = fromDraft({ name: "x", when: "hook", steps: [{ do: "do", text: "act" }] }, []);
  assert.ok(d.ok && d.recipe.steps[0].do === "write");
});

test("a recipe holds only what it can, and an old one still runs", () => {
  assert.deepEqual(stepsOf({ directive: "Read my mail" }), [{ do: "do", text: "Read my mail" }]);
  assert.ok(!tidyRecipe({ trigger: { type: "daily", time: "25:00" }, steps: [{ do: "tell", text: "x" }] }).ok);
  assert.ok(!tidyRecipe({ trigger: { type: "daily", time: "07:00" }, steps: [] }).ok);
  assert.ok(!tidyRecipe({ trigger: { type: "daily", time: "07:00" }, steps: [{ do: "send", text: "x" }] }).ok, "a send with nowhere to go");
  assert.ok(!tidyRecipe({ trigger: { type: "daily", time: "07:00" }, steps: [{ do: "rm", text: "x" }] }).ok);
  assert.deepEqual(tidyTrigger({ type: "daily", time: "07:00", days: [5, 1, 1, 9, 2] }), { type: "daily", time: "07:00", days: [1, 2, 5] });
  assert.deepEqual(tidyTrigger({ type: "daily", time: "07:00", days: [0, 1, 2, 3, 4, 5, 6] }), { type: "daily", time: "07:00" });
  assert.deepEqual(tidyTrigger({ type: "condition", when: "aqi_above" }), { type: "condition", when: "aqi_above", threshold: 150 });
  assert.equal(tidyTrigger({ type: "event", on: "everything" }), null);
  for (const i of IDEAS) {
    const r = tidyRecipe({ ...i, steps: i.steps.map(({ app, ...s }) => ({ ...s, ...(app ? { to: "x" } : {}) })) });
    assert.ok(r.ok, `${i.name}: ${!r.ok && r.error}`);
    // A name in curly brackets that nothing gives would come out blank.
    const key = i.trigger.type === "event" ? i.trigger.on : i.trigger.type === "condition" ? i.trigger.when : i.trigger.type;
    for (const s of i.steps) for (const [, k] of s.text.matchAll(/\{([\w.-]+)\}/g)) assert.ok(["what", "answer", "all", "date", "time", ...TRIGGERS[key].gives].includes(k), `${i.name}: {${k}}`);
  }
});

test("a thing that happened sets off what was waiting for it, and nothing else", () => {
  const spent: Extract<Trigger, { type: "event" }> = { type: "event", on: "spent", over: 500, since: "2026-12-31T09:00:00Z" };
  assert.equal(matches(spent, row("finance.expense", { amount: 750, merchant: "Zepto" }))?.what, "Spent ₹750 at Zepto");
  assert.equal(matches(spent, row("finance.expense", { amount: 200, merchant: "Zepto" })), null);
  assert.equal(matches(spent, row("finance.expense", { amount: 750 }, "2026-12-31T08:00:00Z")), null, "from before it was switched on");
  assert.equal(matches(spent, row("finance.expense", { amount: 750, date: "2026-12-01T10:00:00Z" })), null, "an old receipt found today");
  assert.equal(matches(spent, row("task.done", { title: "750" })), null);
  const read: Extract<Trigger, { type: "event" }> = { type: "event", on: "habit", match: "read" };
  assert.ok(matches(read, row("habit.tick", { habit: "Read 20 pages" })));
  assert.equal(matches(read, row("habit.tick", { habit: "Gym" })), null);
  for (const on of Object.keys(TRIGGERS)) { const t = (on === "daily" ? { type: "daily", time: "07:00" } : on === "hook" ? { type: "hook", n: 1 } : TRIGGERS[on as keyof typeof TRIGGERS].gives.length ? { type: "event", on } : { type: "condition", when: on }) as Trigger; assert.ok(sample(t).what, on); assert.ok(sayTrigger(t).length > 6); }
});

test("a daily one runs once a day, on its days, and never for a time that passed before it was made", () => {
  const t = { type: "daily", time: "02:00" } as const, at = (s: string) => new Date(s);
  assert.ok(dueNow(t, "2026-12-30T02:00:10Z", at("2026-12-31T02:01:00Z"), "Asia/Kolkata"));
  assert.ok(!dueNow(t, "2026-12-31T02:00:10Z", at("2026-12-31T09:00:00Z"), "Asia/Kolkata"));
  assert.ok(!dueNow(t, "2026-12-30T02:00:10Z", at("2026-12-31T01:59:00Z"), "Asia/Kolkata"));
  assert.ok(!dueNow(t, "2026-12-31T15:00:00Z", at("2026-12-31T15:05:00Z"), "Asia/Kolkata"), "made this evening");
  // 20:00 UTC on Thursday is Friday morning in Kolkata.
  const fri = { type: "daily" as const, time: "20:00", days: [5] };
  assert.ok(dueNow(fri, "2026-12-01T00:00:00Z", at("2026-12-31T20:01:00Z"), "Asia/Kolkata"));
  assert.ok(!dueNow({ ...fri, days: [4] }, "2026-12-01T00:00:00Z", at("2026-12-31T20:01:00Z"), "Asia/Kolkata"));
  assert.ok("since" in fromNow(t));
  assert.equal(sayTrigger({ type: "daily", time: "08:00", days: [1, 2, 3, 4, 5] }), "Weekdays at 08:00");
});

test("a call from outside is read flat and small, and its words land where they were asked for", () => {
  const f = flatten({ issue: { title: "Broken link", n: 3 }, tags: ["a", "b"], "bad key!": 1 });
  assert.deepEqual(f, { "issue.title": "Broken link", "issue.n": "3", "tags.0": "a", "tags.1": "b" });
  assert.equal(gist(f), "Broken link");
  assert.equal(flatten("just words").text, "just words");
  assert.ok(Object.keys(flatten(Object.fromEntries(Array.from({ length: 500 }, (_, i) => [`k${i}`, i])))).length <= 40);
  const h = { id: "", what: "Broken link", fields: f };
  assert.equal(fill("{title} has {issue.n} from {nobody}", h), "Broken link has 3 from");
  assert.equal(fill("{answer}", h, { answer: "Say {title}" }), "Say {title}", "what was filled in isn't filled in again");
  assert.equal(fill("{constructor}{toString}", h), "");
});

test("a sentence from the chat becomes a recipe, in the user's own hours", () => {
  const links = [{ id: "l1", app: "telegram" as const, name: "Telegram" }];
  const r = fromDraft({ name: "Brief", when: "daily", time: "8:00", days: [1, 2, 3, 4, 5], steps: [{ do: "do", text: "Read my day" }, { do: "send", text: "{answer}", app: "telegram" }] }, links);
  assert.ok(r.ok && !r.missing);
  assert.deepEqual(r.ok && r.recipe.trigger, { type: "daily", time: "02:30", days: [1, 2, 3, 4, 5] });
  assert.equal(r.ok && r.recipe.steps[1].to, "l1");
  const none = fromDraft({ name: "x", when: "spent", amount: 2000, steps: [{ do: "send", text: "{what}", app: "Slack" }] }, links);
  assert.ok(none.ok && none.missing && none.recipe.steps[0].to === undefined);
});

test("an email subject stays one line, and a body stops at its limit", async () => {
  assert.equal(subjectLine("Hi\r\nBcc: someone@example.com"), "Hi Bcc: someone@example.com");
  assert.match(subjectLine("₹2,000 spent"), /^=\?UTF-8\?B\?/);
  const req = (n: number) => new Request("https://x.test", { method: "POST", body: "a".repeat(n) });
  assert.equal((await readUpTo(req(10), 20))?.length, 10);
  assert.equal(await readUpTo(req(30), 20), null);
});

test("each step has words to start from", () => { for (const s of Object.values(STEPS)) assert.ok(s.ask && s.hint && s.max >= 300); });
