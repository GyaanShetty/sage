/// <reference lib="webworker" />
import { RATE } from "@/core/lecture";

/**
 * Whisper, off to one side so the page stays smooth. The code and the model are
 * fetched the first time and kept by the browser. The sound never leaves here.
 */
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.4.0/dist/transformers.min.js";
type Hear = (pcm: Float32Array, o: object) => Promise<{ text: string }>;
interface Lib { env: { allowLocalModels: boolean; useWasmCache?: boolean }; pipeline: (task: string, model: string, o: object) => Promise<Hear & { dispose?: () => Promise<void> }> }
type Ask = { t: "load"; model: "base" | "small"; cpu?: boolean } | { t: "hear"; id: number; pcm: Float32Array; lang: string };

const me = self as unknown as DedicatedWorkerGlobalScope;
let hear: Awaited<ReturnType<Lib["pipeline"]>> | null = null, on: "webgpu" | "wasm" = "wasm", line: Promise<void> = Promise.resolve();

async function start(model: string, cpu: boolean) {
  const lib = (await import(/* webpackIgnore: true */ LIB)) as Lib; lib.env.allowLocalModels = false; lib.env.useWasmCache = false;
  const gpu = cpu ? null : await (navigator as Navigator & { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu?.requestAdapter().catch(() => null), sizes = new Map<string, [number, number]>();
  const open = (device: "webgpu" | "wasm") => lib.pipeline("automatic-speech-recognition", `onnx-community/whisper-${model}`, {
    device, dtype: device === "webgpu" ? { encoder_model: "fp32", decoder_model_merged: "q4" } : "q8",
    progress_callback: (p: { status: string; file?: string; loaded?: number; total?: number }) => { if (p.status !== "progress" || !p.file || !p.total) return; sizes.set(p.file, [p.loaded ?? 0, p.total]); const all = [...sizes.values()]; me.postMessage({ t: "got", loaded: all.reduce((n, x) => n + x[0], 0), total: all.reduce((n, x) => n + x[1], 0) }); },
  });
  await hear?.dispose?.(); hear = null;
  if (gpu) { try { hear = await open("webgpu"); on = "webgpu"; } catch { sizes.clear(); } }
  if (!hear) { hear = await open("wasm"); on = "wasm"; }
  // The first run sets everything up, so it is done on silence and not on the first words.
  await hear(new Float32Array(RATE), { language: "en", max_new_tokens: 4 });
  me.postMessage({ t: "ready", on });
}

me.onmessage = (e: MessageEvent<Ask>) => {
  const m = e.data;
  line = line.then(async () => {
    try {
      if (m.t === "load") { await start(m.model, !!m.cpu); return; }
      if (!hear) throw new Error("not ready");
      const t = performance.now(), r = await hear(m.pcm, { task: "transcribe", max_new_tokens: 400, ...(m.lang ? { language: m.lang } : {}) });
      me.postMessage({ t: "heard", id: m.id, text: r.text, ms: performance.now() - t, on });
    } catch (x) { me.postMessage({ t: "broke", id: m.t === "hear" ? m.id : null, on, why: String((x as Error)?.message ?? x).slice(0, 300) }); }
  });
};
