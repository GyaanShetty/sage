"use client";

import { create } from "zustand";
import { Cutter, RATE, Slower, tidy, type Line, type Piece } from "@/core/lecture";

/**
 * A lecture being listened to. It lives outside the page, so walking off to
 * another part of SAGE in the middle of one doesn't end it.
 */
export type Size = "base" | "small";
interface State {
  phase: "idle" | "on" | "paused"; model: "none" | "loading" | "ready" | "failed"; got: [number, number]; on: "webgpu" | "wasm" | "";
  size: Size; lang: string; lines: Line[]; seconds: number; /** Seconds of sound not written out yet. */ behind: number; level: number; bad: string; title: string; from: "mic" | "file"; lost: number;
}
const KEY = "sage-lecture", EMPTY = { lines: [] as Line[], seconds: 0, behind: 0, level: 0, title: "", lost: 0 };
const kept = (): Partial<State> => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<State> | null; return d && Array.isArray(d.lines) ? { lines: d.lines, seconds: Number(d.seconds) || 0, title: String(d.title ?? ""), ...(d.size === "small" ? { size: d.size } : {}), lang: String(d.lang ?? "en") } : {}; } catch { return {}; } };
export const useLecture = create<State>(() => ({ phase: "idle", model: "none", got: [0, 0], on: "", size: "base", lang: "en", bad: "", from: "mic", ...EMPTY }));
const set = useLecture.setState, get = useLecture.getState;
const keep = () => { const { lines, seconds, title, size, lang } = get(); try { localStorage.setItem(KEY, JSON.stringify({ lines, seconds, title, size, lang })); } catch { set({ bad: "This browser has no room left to keep the words. Make the notes before closing the page." }); } };
let opened = false;
/** Whatever was being written when the page last closed. */
export const open = () => { if (!opened) { opened = true; set(kept()); } };
export const change = (by: Partial<Pick<State, "title" | "lang" | "size">>) => { const was = get().size; set(by); keep(); if (by.size && by.size !== was && get().model !== "none") { worker?.terminate(); worker = null; waiting = sent ? [sent, ...waiting] : waiting; sent = null; set({ model: "none" }); if (waiting.length || get().phase !== "idle") void load(); } };

let worker: Worker | null = null, waiting: (Piece & { id: number })[] = [], sent: (Piece & { id: number }) | null = null, count = 0, cpu = false;
const tally = () => set({ behind: [...waiting, ...(sent ? [sent] : [])].reduce((n, p) => n + p.pcm.length, 0) / RATE });
const next = () => { if (!worker || sent || !waiting.length || get().model !== "ready") { tally(); return; } sent = waiting.shift()!; worker.postMessage({ t: "hear", id: sent.id, pcm: sent.pcm, lang: get().lang }); tally(); };
const give = (p: Piece) => { waiting.push({ ...p, id: ++count }); next(); };

export function load(): Promise<void> {
  if (get().model === "loading" || get().model === "ready") return Promise.resolve();
  set({ model: "loading", got: [0, 0], bad: "" });
  worker?.terminate(); const w = worker = new Worker(new URL("./hear.worker.ts", import.meta.url));
  const again = () => { if (sent) { waiting.unshift(sent); sent = null; } cpu = true; w.terminate(); worker = null; set({ model: "none" }); void load(); };
  w.onmessage = (e: MessageEvent<{ t: string; id?: number | null; text?: string; loaded?: number; total?: number; on?: "webgpu" | "wasm"; why?: string }>) => {
    if (w !== worker) return;
    const m = e.data;
    if (m.t === "got") set({ got: [m.loaded!, m.total!] });
    else if (m.t === "ready") { set({ model: "ready", on: m.on! }); next(); }
    else if (m.t === "heard" && sent?.id === m.id) {
      // Some graphics chips answer with nothing but punctuation. The processor is slower and always right.
      if (m.on === "webgpu" && /^[\s!?.,]{4,}$/.test(m.text ?? "")) { again(); return; }
      const text = tidy(m.text ?? ""), at = sent!.at; sent = null;
      if (text) { set((s) => ({ lines: [...s.lines, { at, text }].sort((a, b) => a.at - b.at) })); keep(); }
      next();
    } else if (m.t === "broke") {
      if (m.on === "webgpu") { again(); return; }
      if (m.id == null) { w.terminate(); worker = null; set({ model: "failed", bad: /429/.test(m.why ?? "") ? "The site that keeps the listening model is busy. Wait a minute and try again. What was recorded is still here." : "The listening model did not arrive. Check your connection and try again. What was recorded is still here." }); return; }
      sent = null; set((s) => ({ lost: s.lost + 1 })); next();
    }
  };
  w.onerror = () => { if (w !== worker) return; w.terminate(); worker = null; if (sent) { waiting.unshift(sent); sent = null; } set({ model: "failed", bad: "The listening part stopped. Try it again." }); };
  w.postMessage({ t: "load", model: get().size, cpu });
  return Promise.resolve();
}

let mic: { stream: MediaStream; ctx: AudioContext; cutter: Cutter; offset: number; heard: number } | null = null, awake: WakeLockSentinel | null = null;
// The wake word holds the microphone, and gives it up while something else has it.
const tell = (s: string) => { window.dispatchEvent(new CustomEvent("sage:voice-state", { detail: s })); window.dispatchEvent(new CustomEvent("sage:lecture", { detail: s !== "off" })); };
const stay = () => void navigator.wakeLock?.request("screen").then((l) => { awake = l; if (get().phase !== "on") void l.release(); }, () => undefined);
const back = () => { if (document.visibilityState === "visible" && get().phase === "on") { stay(); void mic?.ctx.resume(); } };
const ask = (e: BeforeUnloadEvent) => { if (get().phase !== "idle" || get().behind > 0) e.preventDefault(); };

export async function record(): Promise<void> {
  if (mic) return;
  set({ bad: "", from: "mic" });
  let stream: MediaStream | null = null, ctx: AudioContext | null = null;
  try {
    tell("lecture");
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true, autoGainControl: true } });
    ctx = new AudioContext(); await ctx.audioWorklet.addModule("/lecture-mic.js");
    const node = new AudioWorkletNode(ctx, "lecture-mic", { numberOfOutputs: 1 }), slow = new Slower(ctx.sampleRate), now = { stream, ctx, cutter: new Cutter(), offset: Math.ceil(get().seconds), heard: 0 };
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      if (mic !== now || get().phase !== "on") return;
      const pcm = slow.push(e.data); now.heard += pcm.length; let top = 0; for (const v of pcm) top = Math.max(top, Math.abs(v));
      set((s) => ({ seconds: now.offset + now.heard / RATE, level: Math.max(top, s.level * 0.7) }));
      for (const p of now.cutter.push(pcm)) give({ at: now.offset + p.at, pcm: p.pcm });
    };
    ctx.createMediaStreamSource(stream).connect(node); node.connect(ctx.destination);
    stream.getAudioTracks()[0].onended = () => { if (mic === now) { stop(); set({ bad: "The microphone was taken away, so the recording stopped there." }); } };
    mic = now; set({ phase: "on" }); stay(); document.addEventListener("visibilitychange", back); window.addEventListener("beforeunload", ask); void load();
  } catch (e) {
    stream?.getTracks().forEach((t) => t.stop()); void ctx?.close(); tell("off");
    set({ phase: "idle", bad: (e as Error).name === "NotAllowedError" ? "SAGE may not use the microphone. Allow it in the address bar, then press Record again." : (e as Error).name === "NotFoundError" ? "No microphone was found." : "The microphone would not start. Something else may be using it." });
  }
}
export const pause = () => { if (mic) { const on = get().phase === "on"; set({ phase: on ? "paused" : "on", level: 0 }); if (on) void awake?.release(); else { stay(); void mic.ctx.resume(); } } };
export function stop(): void {
  const m = mic; if (!m) return;
  mic = null; m.stream.getTracks().forEach((t) => { t.onended = null; t.stop(); }); void m.ctx.close(); void awake?.release();
  const last = m.cutter.rest(); set({ phase: "idle", level: 0 }); if (last) give({ at: m.offset + last.at, pcm: last.pcm });
  document.removeEventListener("visibilitychange", back); tell("off"); keep();
}

/** A recording made elsewhere. */
export async function hearFile(f: File): Promise<void> {
  if (f.size > 300 * 1024 * 1024) { set({ bad: "That is over 300 MB. Cut it in two, or save only the sound." }); return; }
  set({ bad: "", from: "file", ...(get().title ? {} : { title: f.name.replace(/\.[^.]+$/, "").slice(0, 120) }) }); void load();
  try {
    const a = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await f.arrayBuffer()), offset = Math.ceil(get().seconds), cut = new Cutter(), ch = Array.from({ length: a.numberOfChannels }, (_, i) => a.getChannelData(i));
    for (let i = 0; i < a.length; i += RATE * 10) {
      const n = Math.min(RATE * 10, a.length - i), b = new Float32Array(n); for (let j = 0; j < n; j++) { let v = 0; for (const c of ch) v += c[i + j]; b[j] = v / ch.length; }
      for (const p of cut.push(b)) waiting.push({ at: offset + p.at, pcm: p.pcm, id: ++count });
    }
    const last = cut.rest(); if (last) waiting.push({ at: offset + last.at, pcm: last.pcm, id: ++count });
    set({ seconds: offset + a.duration }); window.addEventListener("beforeunload", ask); keep(); next();
    if (!waiting.length && !sent) set({ bad: "Nobody could be heard in that." });
  } catch { set({ bad: "This browser can't read that file. MP3, M4A and WAV work." }); }
}

export function clear(): void { stop(); waiting = []; if (sent) { worker?.terminate(); worker = null; sent = null; set({ model: "none" }); } set({ ...EMPTY, bad: "" }); window.removeEventListener("beforeunload", ask); try { localStorage.removeItem(KEY); } catch { /* nothing kept */ } }
