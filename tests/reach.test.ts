import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateText } from "ai";
import { getModel } from "@/infrastructure/llm";
import { ModelTimeout, timeboxed } from "@/infrastructure/llm/timebox";
import { orGiveUp } from "@/lib/budget";
import { calculate, findPage, readCommand, wantsToGo } from "@/lib/command";
import { ALIASES, GROUP_ORDER, PAGES } from "@/features/shell/components/pages";

/* ── a model that goes quiet ─────────────────────────────────────────────── */

const reply = (text: string) => new Response(JSON.stringify({
  candidates: [{ content: { role: "model", parts: [{ text }] }, finishReason: "STOP" }],
  usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 },
}), { status: 200, headers: { "content-type": "application/json" } });

/** Stands in for Google. `answer` is given the model id each request names. */
async function withGoogle<T>(answer: (id: string, signal?: AbortSignal | null) => Promise<Response>, run: (asked: string[]) => Promise<T>): Promise<T> {
  const real = globalThis.fetch;
  const asked: string[] = [];
  process.env.GOOGLE_GENERATIVE_AI_API_KEY = "test-key";
  process.env.GOOGLE_GENERATIVE_AI_API_KEYS = "";
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const id = String(url).match(/models\/([^:]+):/)?.[1];
    if (!id) return new Response("[]", { status: 200, headers: { "content-type": "application/json" } });
    asked.push(id);
    return answer(id, init?.signal);
  }) as typeof fetch;
  try { return await run(asked); } finally { globalThis.fetch = real; }
}

const hang = (signal?: AbortSignal | null) =>
  new Promise<Response>((_, reject) => signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));

test("a model that never answers is dropped for the next one", async () => {
  await withGoogle(
    (id, signal) => (id === "gemini-flash-latest" ? hang(signal) : Promise.resolve(reply("here"))),
    async (asked) => {
      const { text } = await generateText({ model: getModel("smart", { attemptMs: 80, totalMs: 5_000 })!, prompt: "hi" });
      assert.equal(text, "here");
      assert.equal(asked.length, 2);
      assert.equal(asked[0], "gemini-flash-latest");
      assert.notEqual(asked[1], asked[0]);
    },
  );
});

test("when every model is quiet the caller hears about it while there is still time", async () => {
  await withGoogle((_, signal) => hang(signal), async (asked) => {
    const started = Date.now();
    await assert.rejects(
      generateText({ model: getModel("smart", { attemptMs: 100, totalMs: 3_000 })!, prompt: "hi" }),
      /did not answer/,
    );
    assert.ok(Date.now() - started < 3_500, "ran past its total");
    assert.ok(asked.length <= 8, `asked ${asked.length} times: the SDK is retrying what was already given up on`);
  });
});

test("an overload is not multiplied by the SDK's own retries", async () => {
  const busy = () => new Response(JSON.stringify({ error: { code: 503, message: "This model is currently experiencing high demand", status: "UNAVAILABLE" } }), { status: 503, headers: { "content-type": "application/json" } });
  await withGoogle(async () => busy(), async (asked) => {
    // Too little time left for a second try, so one refusal is the end of it.
    await assert.rejects(generateText({ model: getModel("smart", { attemptMs: 1_000, totalMs: 1_000 })!, prompt: "hi" }), /high demand/);
    assert.equal(asked.length, 1);
  });
});

test("closing the page stops the asking", async () => {
  await withGoogle((_, signal) => hang(signal), async (asked) => {
    const ctl = new AbortController();
    setTimeout(() => ctl.abort(), 40);
    await assert.rejects(generateText({ model: getModel("smart", { attemptMs: 2_000, totalMs: 9_000 })!, prompt: "hi", abortSignal: ctl.signal }));
    assert.equal(asked.length, 1);
  });
});

test("a call that has settled is never aborted behind its back", async () => {
  let aborted = false;
  const out = await timeboxed(async (signal) => { signal.addEventListener("abort", () => { aborted = true; }); return "stream"; }, 30);
  await new Promise((r) => setTimeout(r, 60));
  assert.equal(out, "stream");
  assert.equal(aborted, false, "a stream that has started must be left to finish");
  await assert.rejects(timeboxed(() => new Promise(() => {}), 10), ModelTimeout);
});

test("work that is late is reported as late", async () => {
  await assert.rejects(orGiveUp(new Promise(() => {}), 10), /gave up/);
  assert.equal(await orGiveUp(Promise.resolve(4), 1_000), 4);
});

/* ── what a line is asking for ───────────────────────────────────────────── */

test("a sentence reaches the page it names", () => {
  const to = (s: string) => findPage(s, PAGES, ALIASES)?.href ?? null;
  assert.equal(to("open markets"), "/markets");
  assert.equal(to("take me to my budget please"), "/budget");
  assert.equal(to("Hey Sage, show me the stock crowler"), "/crowler");
  assert.equal(to("go to god's eye"), "/atlas", "the two maps are one");
  assert.equal(to("open up the whiteboard"), "/board");
  assert.equal(to("show me what my inbox looks like"), "/mail");
  assert.equal(to("open gods-eye"), "/atlas");
  assert.equal(to("dash"), "/dashboard");
  assert.equal(to("streaks"), "/habits");
  assert.equal(to("open the pod bay doors"), null, "a phrase that names nothing must not go anywhere");
  // Every page is reachable by its own name, and by its address.
  for (const p of PAGES) {
    assert.equal(to(`open ${p.label}`), p.href, p.label);
    assert.equal(to(p.href.slice(1)), p.href, p.href);
  }
});

test("asking to go somewhere is told apart from mentioning it", () => {
  assert.ok(wantsToGo("open markets"));
  assert.ok(wantsToGo("Sage, take me to habits"));
  assert.ok(!wantsToGo("how did markets do today"));
  assert.ok(!wantsToGo("the show was good"));
});

test("every alias points at a page, and every group is one run on the dial", () => {
  for (const [word, href] of Object.entries(ALIASES)) assert.ok(PAGES.some((p) => p.href === href), `${word} → ${href}`);
  const runs = PAGES.map((p) => p.group).filter((g, i, all) => g !== all[i - 1]);
  assert.deepEqual(runs, [...GROUP_ORDER]);
});

const IST = "Asia/Kolkata";
/** Sunday 27 December 2026, 12:30 in Bengaluru. */
const NOON = new Date("2026-12-27T07:00:00Z");
const local = (iso: string | null) => iso && new Intl.DateTimeFormat("en-GB", { timeZone: IST, weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso));

test("a task takes its time out of its own sentence", () => {
  const task = (s: string) => {
    const c = readCommand(s, IST, NOON);
    assert.equal(c?.kind, "task", s);
    return c as { title: string; at: string | null };
  };
  assert.deepEqual(task("task buy milk"), { kind: "task", title: "Buy milk", at: null });
  let t = task("task call mum friday 6pm");
  assert.equal(t.title, "Call mum");
  assert.equal(local(t.at), "Fri 01 Jan, 18:00");
  t = task("add a task submit DBMS lab tomorrow at 9:30 am");
  assert.equal(t.title, "Submit DBMS lab");
  assert.equal(local(t.at), "Mon 28 Dec, 09:30");
  t = task("todo pay fees by 5 jan");
  assert.equal(t.title, "Pay fees");
  assert.equal(local(t.at), "Tue 05 Jan, 18:00");
  // The next Sunday, not this one, which is already half gone.
  assert.equal(local(task("task wash car sunday").at), "Sun 03 Jan, 18:00");
  // Words that only look like times stay in the name.
  assert.equal(task("task book tomorrowland tickets").title, "Book tomorrowland tickets");
  assert.equal(task("task read chapter 7 of monkey king").title, "Read chapter 7 of monkey king");
  assert.equal(task("task read chapter 7 of monkey king").at, null);
});

test("a reminder needs a time, and says so by becoming a task", () => {
  let c = readCommand("remind me to stretch in 20 minutes", IST, NOON);
  assert.deepEqual(c, { kind: "remind", text: "Stretch", at: "2026-12-27T07:20:00.000Z" });
  c = readCommand("remind me at 9pm to take the bins out", IST, NOON);
  assert.equal(c?.kind, "remind");
  assert.equal((c as { text: string }).text, "Take the bins out");
  assert.equal(local((c as { at: string }).at), "Sun 27 Dec, 21:00");
  // Eleven in the morning has gone, so it is tomorrow's.
  c = readCommand("remind me 11am standup", IST, NOON);
  assert.equal(local((c as { at: string }).at), "Mon 28 Dec, 11:00");
  assert.equal(readCommand("remind me to be kind", IST, NOON)?.kind, "task");
});

test("the other verbs", () => {
  assert.deepEqual(readCommand("spend 250 coffee", IST), { kind: "spend", amount: 250, merchant: "Coffee" });
  assert.deepEqual(readCommand("paid ₹1,299.50 for headphones #gear", IST), { kind: "spend", amount: 1299.5, merchant: "Headphones", category: "gear" });
  assert.deepEqual(readCommand("note the wifi password is on the router", IST), { kind: "note", text: "The wifi password is on the router" });
  assert.deepEqual(readCommand("done gym", IST), { kind: "habit", name: "gym" });
  assert.deepEqual(readCommand("ask why is the sky blue", IST), { kind: "ask", text: "why is the sky blue" });
  assert.equal(readCommand("what's on today?", IST)?.kind, "ask");
  // Searches are not commands.
  for (const s of ["markets", "TCS", "notes", "tasks", "spending", "remind", "note", "task", "donet"]) assert.equal(readCommand(s, IST), null, s);
});

test("sums", () => {
  assert.equal(calculate("2+3*4"), 14);
  assert.equal(calculate("(2+3)*4"), 20);
  assert.equal(calculate("-3 - -4"), 1);
  assert.equal(calculate("1,200 × 18%"), 216);
  assert.equal(calculate("10%3"), 1);
  assert.equal(calculate("1/0"), null);
  assert.equal(calculate("2+"), null);
  assert.equal(calculate("(1+2"), null);
  assert.equal(calculate("process.exit()"), null);
  assert.deepEqual(readCommand("=12*3.5", IST), { kind: "sum", expression: "12*3.5", value: 42 });
  assert.equal(readCommand("2026-12-27 plan", IST), null);
});

test("a question SAGE can work out is worked out, not handed to chat", () => {
  const read = (s: string) => { const c = readCommand(s, IST); return c?.kind === "read" ? `${c.what}:${c.text}` : c?.kind ?? null; };
  assert.equal(read("about priya"), "about:priya");
  assert.equal(read("What do you know about the Goldman OA?"), "about:the Goldman OA");
  assert.equal(read("what if I quit the gym"), "if:I quit the gym");
  assert.equal(read("should I buy a bike?"), "if:buy a bike");
  assert.equal(read("break down write the report"), "split:write the report");
  for (const s of ["what next", "what's next?", "what should I do", "What should I do first?"]) assert.equal(read(s), "next:", s);
  for (const s of ["what's off", "anything odd?"]) assert.equal(read(s), "off:", s);
  assert.equal(read("my week"), "week:"); assert.equal(read("how was my week?"), "week:");
  assert.equal(read("last night"), "night:");
  // Still searches, or still for chat.
  for (const s of ["about", "week", "next", "splits", "nightly build"]) assert.equal(read(s), null, s);
  assert.equal(read("ask what should I do first"), "ask");
  assert.equal(read("what's the capital of peru?"), "ask");
  assert.deepEqual(readCommand("journal slept badly", IST), { kind: "journal", text: "Slept badly" });
});

test("a journal page belongs to his day, not the server's", async () => {
  const { journalDay } = await import("@/lib/config");
  // Half past one in the morning in India is still yesterday in UTC.
  assert.equal(journalDay(new Date("2026-12-26T20:00:00Z")).toISOString(), "2026-12-27T00:00:00.000Z");
  assert.equal(journalDay(new Date("2026-12-27T12:00:00Z")).toISOString(), "2026-12-27T00:00:00.000Z");
});

test("a stored note reads as text, at any depth", async () => {
  const { docText } = await import("@/lib/doc-text");
  const p = (...parts: string[]) => ({ type: "paragraph", content: parts.map((text) => ({ type: "text", text })) });
  assert.equal(docText({ type: "doc", content: [p("Call ", "Priya", " back"), p("then lunch")] }), "Call Priya back\nthen lunch");
  // A list nests three deep. The old reader only ever looked two down.
  assert.equal(docText({ type: "doc", content: [{ type: "bulletList", content: [{ type: "listItem", content: [p("milk")] }, { type: "listItem", content: [p("eggs")] }] }] }), "milk\neggs");
  assert.equal(docText(null), "");
  assert.equal(docText({ type: "doc", content: [] }), "");
});

test("a name in any script survives being turned into search terms", async () => {
  const { searchTerms } = await import("@/core/dossier");
  assert.deepEqual(searchTerms("Zoë"), ["Zoë"]);
  assert.deepEqual(searchTerms("call with प्रिया"), ["प्रिया"]);
});

test("every internal link goes to a page that exists", () => {
  const app = path.join(process.cwd(), "app");
  const pages = new Set([...fs.readdirSync(app), ...fs.readdirSync(path.join(app, "(shell)")), "skills", "gods-eye", "boards"]);
  const lost: string[] = [];
  const walk = (dir: string) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const at = path.join(dir, f.name);
      if (f.isDirectory()) walk(at);
      else if (/\.tsx?$/.test(f.name)) {
        for (const m of fs.readFileSync(at, "utf8").matchAll(/(?:href[=:?]?\s*[^,;\n]{0,60}?|push\()["'`]\/([a-z][a-z0-9-]*)(?=["'`/?#])/g)) if (!pages.has(m[1])) lost.push(`${path.relative(app, at)} → /${m[1]}`);
      }
    }
  };
  for (const d of ["app", "core", "features", "components", "lib"]) walk(path.join(process.cwd(), d));
  assert.deepEqual(lost, []);
});

const body = (code: number, message: string, status: string) => new Response(JSON.stringify({ error: { code, message, status } }), { status: code, headers: { "content-type": "application/json" } });

test("a retired model at the end of the list does not end the call", async () => {
  // The first is busy once, everything after it is gone, and the first is back by then.
  let lead = "", turns = 0;
  await withGoogle(
    async (id) => {
      lead ||= id;
      if (id !== lead) return body(404, `This model models/${id} is no longer available to new users.`, "NOT_FOUND");
      turns += 1;
      return turns === 1 ? body(503, "This model is currently experiencing high demand", "UNAVAILABLE") : reply("back");
    },
    async (asked) => {
      const { text } = await generateText({ model: getModel("fast", { attemptMs: 2_000, totalMs: 9_000 })!, prompt: "hi" });
      assert.equal(text, "back");
      assert.ok(asked.length >= 3);
      assert.equal(asked[asked.length - 1], lead);
    },
  );
});
