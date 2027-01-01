"use client";

import { FRAME, mayFetch } from "./inside";

export interface Table { title: string; cols: string[]; rows: (string | number | boolean | null)[][]; of: number }
export type Rich = { table: Table; png?: undefined } | { png: string; table?: undefined };
export interface PyRun { ok: boolean; stdout: string; stderr: string; code: number | null; timedOut: boolean; rich: Rich[]; /** It never ran: this browser can't, or Python didn't arrive. */ error?: string }
export interface PyFile { name: string; bytes: ArrayBuffer }
export type Stage = "start" | "packages" | "run";
export const STAGE: Record<Stage, string> = { start: "Starting Python. The first time takes a little longer", packages: "Getting the parts it uses", run: "Running" };

const CACHE = "sage-python-1", PATIENCE = 60_000;
interface Box { el: HTMLIFrameElement; send: (m: unknown) => void; up: Promise<boolean>; on: ((m: Record<string, unknown>) => void) | null; end: () => void }
let box: Box | null = null, line: Promise<unknown> = Promise.resolve(), count = 0;

/** Out of this browser's own store, so Python is only ever downloaded once. */
async function part(u: string): Promise<{ bytes: ArrayBuffer; type: string } | null> {
  if (!mayFetch(u)) return null;
  const store = await caches.open(CACHE).catch(() => null);
  let r = await store?.match(u).catch(() => undefined);
  if (!r) { r = await fetch(u, { credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) return null; await store?.put(u, r.clone()).catch(() => undefined); }
  return { bytes: await r.arrayBuffer(), type: r.headers.get("content-type") ?? "application/octet-stream" };
}

function open(): Box {
  if (box) return box;
  const el = document.createElement("iframe"); el.hidden = true; el.title = "Python"; el.setAttribute("sandbox", "allow-scripts"); el.srcdoc = FRAME;
  const send = (m: unknown) => el.contentWindow?.postMessage(m, "*");
  let yes: (ok: boolean) => void = () => {};
  const mine: Box = { el, send, on: null, up: new Promise<boolean>((r) => { yes = r; setTimeout(() => r(false), 8000); }), end: () => { window.removeEventListener("message", hear); el.remove(); if (box === mine) box = null; } };
  const hear = (e: MessageEvent) => {
    if (e.source !== el.contentWindow) return;
    const m = e.data as { t?: string; id?: number; u?: string };
    if (m?.t === "up") yes(true);
    else if (m?.t === "get") void part(String(m.u)).catch(() => null).then((p) => send({ t: "got", id: m.id, ...(p ?? {}) }));
    else mine.on?.(m as Record<string, unknown>);
  };
  window.addEventListener("message", hear); document.body.append(el);
  return (box = mine);
}

const never = (error: string): PyRun => ({ ok: false, stdout: "", stderr: "", code: null, timedOut: false, rich: [], error });
/** Stops whatever is going, along with the Python it was going in. */
export function stopPython(): void { const b = box; b?.end(); b?.on?.({ t: "stopped" }); }

async function one(code: string, by: { /** Run first, in the same place. Its lines are not counted. */ before?: string; stdin?: string; files?: PyFile[]; onStage?: (s: Stage) => void; patience?: number }): Promise<PyRun> {
  if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") return never("This browser cannot run Python.");
  const b = open(), id = ++count, patience = by.patience ?? PATIENCE;
  if (!(await b.up)) { b.end(); return never("Python would not start here."); }
  return new Promise<PyRun>((done) => {
    let timer: ReturnType<typeof setTimeout>;
    const finish = (r: PyRun, end = false) => { clearTimeout(timer); b.on = null; if (end) b.end(); done(r); };
    // Coming down a slow line is not the program's fault, so its own time starts when it does.
    const wait = (ms: number, r: PyRun) => { clearTimeout(timer); timer = setTimeout(() => finish(r, true), ms); };
    wait(150_000, never("Python took too long to arrive. Check your connection and try again."));
    b.on = (m) => {
      if (m.t === "at") { by.onStage?.(m.s as Stage); if (m.s === "run") wait(patience, { ok: false, stdout: "", stderr: `Stopped after ${patience / 1000} seconds. That is usually a loop that never ends.`, code: null, timedOut: true, rich: [] }); }
      else if (m.t === "done" && m.id === id) finish({ ok: m.code === 0, stdout: String(m.stdout), stderr: String(m.stderr), code: Number(m.code), timedOut: false, rich: m.rich as Rich[] });
      else if (m.t === "stopped") finish({ ok: false, stdout: "", stderr: "Stopped.", code: null, timedOut: false, rich: [] });
      // Out of memory or stack: Python itself has gone, so the next run starts a new one.
      else if (m.t === "broke") finish(m.ready ? { ok: false, stdout: "", stderr: `Python fell over: ${String(m.why).slice(0, 400)}`, code: 1, timedOut: false, rich: [] } : never("Python did not arrive. Check your connection and try again."), true);
      else if (m.t === "dead") finish(never("Python would not start here."), true);
    };
    b.send({ t: "run", id, code, before: by.before, stdin: by.stdin ?? "", files: by.files ?? [] });
  });
}

/** Runs a program on this device, one at a time. */
export function runPython(code: string, by: Parameters<typeof one>[1] = {}): Promise<PyRun> {
  const mine = line.then(() => one(code, by)); line = mine.catch(() => undefined); return mine;
}
