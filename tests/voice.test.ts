import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { askForAudio, steady } from "@/infrastructure/tts/stream";
import { nextLink, STEADY_MS, type Link } from "@/features/voice/link";

const serve = async (h: http.RequestListener) => { const s = http.createServer(h); await new Promise<void>((r) => s.listen(0, "127.0.0.1", r)); return { url: `http://127.0.0.1:${(s.address() as AddressInfo).port}/`, end: () => { s.closeAllConnections(); s.close(); } }; };
const size = async (s: ReadableStream<Uint8Array>) => { let n = 0; for (const r = s.getReader(); ; ) { const { done, value } = await r.read(); if (done) return n; n += value.length; } };

test("a voice that answers in time is heard to the end, however long it talks", async () => {
  const s = await serve((_, res) => { let n = 0; const t = setInterval(() => { res.write(Buffer.alloc(1000)); if (++n === 12) { clearInterval(t); res.end(); } }, 50); });
  try { const r = await askForAudio(s.url, {}, 200); assert.equal(await size(steady(r.body!)), 12_000); } finally { s.end(); }
});

test("one that never answers is dropped, and so is one that goes quiet", async () => {
  const mute = await serve(() => {}), stall = await serve((_, res) => { res.write(Buffer.alloc(1000)); });
  try {
    await assert.rejects(askForAudio(mute.url, {}, 100), /timeout|abort/i);
    const r = await askForAudio(stall.url, {}, 1000);
    await assert.rejects(size(steady(r.body!, 100)), /went quiet/);
  } finally { mute.end(); stall.end(); }
});

test("no voice puts a clock on its own audio", () => {
  for (const f of ["infrastructure/tts/fish.ts", "infrastructure/tts/cartesia.ts"]) assert.doesNotMatch(fs.readFileSync(f, "utf8"), /AbortSignal\.timeout/, f);
  const route = fs.readFileSync("app/api/voice/speak/route.ts", "utf8");
  assert.doesNotMatch(route.slice(0, route.indexOf("Gemini free tier (deep")), /AbortSignal\.timeout/);
});

test("a dropped line is picked up where it was, and a dead model is passed over", () => {
  const at: Link = { model: 0, handle: "h", quick: 0 };
  assert.deepEqual(nextLink(at, { ready: true, aged: STEADY_MS }, 3), { ...at, wait: 0 });
  assert.equal(nextLink(at, { ready: true, aged: 900 }, 3)?.handle, "h");
  assert.deepEqual([nextLink({ ...at, handle: null }, { ready: false, aged: 0 }, 3)?.model, nextLink(at, { ready: false, aged: 0 }, 3)?.model, nextLink(at, { ready: false, aged: 0 }, 3)?.handle], [1, 0, null]);
  assert.equal(nextLink({ model: 2, handle: null, quick: 0 }, { ready: false, aged: 0 }, 3), null);
  assert.equal(nextLink(at, { ready: false, aged: 0, net: true }, 3)?.model, 0, "a lost network is not the model's fault");
  // Whatever goes wrong, it stops in the end.
  for (const e of [{ ready: true, aged: 10 }, { ready: false, aged: 0 }, { ready: false, aged: 0, net: true }]) { let l: Link | null = at, n = 0; while (l && n < 90) { l = nextLink(l, e, 3); n++; } assert.ok(n < 20); }
});
