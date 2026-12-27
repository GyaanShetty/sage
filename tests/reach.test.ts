import { test } from "node:test";
import assert from "node:assert/strict";
import { generateText } from "ai";
import { getModel } from "@/infrastructure/llm";
import { ModelTimeout, timeboxed } from "@/infrastructure/llm/timebox";
import { orGiveUp } from "@/lib/budget";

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
