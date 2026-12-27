import { test } from "node:test";
import assert from "node:assert/strict";
import { invalidate, shareJson } from "@/lib/share";
import { DATA_CHANGED, notifyDataChanged } from "@/lib/live";

/** A server that answers with how many times it has been asked, when told to. */
function server() {
  const waiting: { answer: () => void; fail: () => void }[] = [];
  let asked = 0;
  globalThis.fetch = ((): Promise<Response> => { const n = ++asked; return new Promise((ok, no) => waiting.push({ answer: () => ok(Response.json({ data: n })), fail: () => no(new Error("lost")) })); }) as typeof fetch;
  return { waiting, get asked() { return asked; } };
}
const page = () => { (globalThis as { window?: unknown }).window = new EventTarget(); return globalThis.window; };

test("a panel told something changed never reads the answer from before the change", async () => {
  page(); invalidate();
  const s = server(), first = shareJson<{ data: number }>("/api/x");
  s.waiting[0].answer(); assert.equal((await first).data, 1);
  // Two panels re-read in the same breath: one request between them, and a new one.
  const read: Promise<{ data: number }>[] = [];
  const panel = () => { read.push(shareJson<{ data: number }>("/api/x")); };
  window.addEventListener(DATA_CHANGED, panel); window.addEventListener(DATA_CHANGED, () => panel());
  notifyDataChanged("products");
  assert.equal(s.asked, 2);
  s.waiting[1].answer();
  assert.deepEqual((await Promise.all(read)).map((r) => r.data), [2, 2]);
});

test("a request already on its way when the change is made is not shared with whoever asks after it", async () => {
  page(); invalidate();
  const s = server(), before = shareJson<{ data: number }>("/api/y");
  notifyDataChanged();
  const after = shareJson<{ data: number }>("/api/y");
  assert.equal(s.asked, 2);
  s.waiting[1].answer(); assert.equal((await after).data, 2);
  // The old one failing late must not throw away the new one's answer.
  s.waiting[0].fail(); await assert.rejects(before);
  assert.equal((await shareJson<{ data: number }>("/api/y")).data, 2);
  assert.equal(s.asked, 2);
});
