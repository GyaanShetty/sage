"use client";

import { offlineStore, withOffline } from "@/lib/offline";
import { WARM, dated, keepable } from "@/lib/warm";

/**
 * One request per address, shared by everyone who asks for it, and the last
 * answer kept so a page opens with what it showed before.
 *
 * Three things happen here, all by URL:
 *
 *   · Sharing. A dozen panels that want the same reading on the same load make
 *     one request between them, and one arriving a moment later gets the same
 *     answer. The window is ten seconds, so nothing live goes stale.
 *   · Asking early. The page's first questions are asked by a script in the
 *     head, before any of this has loaded, and again when a link is pointed at.
 *     Whoever asks properly afterwards is handed that answer.
 *   · Keeping. The last answer to each stays on this device. A page paints
 *     from it at once and corrects itself when the new one lands.
 *
 * What is kept is never passed off as new: it goes out with the time it
 * arrived, a day's figures are not shown on another day, and anything saved
 * throws the lot away, because an answer from before a change is wrong.
 */
export interface Envelope { ok?: boolean; data?: unknown; error?: string }
export interface Kept { json: unknown; at: number }
interface Entry { inflight: Promise<unknown> | null; value: unknown; at: number; /** Asked for ahead of time and not yet handed over. */ early?: boolean }

const entries = new Map<string, Entry>(), kept = new Map<string, Kept>(), ears = new Set<() => void>();
const FRESH_MS = 10_000, DAY = 86_400_000;
/** Goes up with every change, so an answer that set out before one isn't kept after it. */
let turn = 0;

declare global { interface Window { __early?: Record<string, Promise<unknown>> } }

/* ── on this device ─────────────────────────────────────────────────────── */

const NAME = "sage-kept", STORE = "answers", MOST = 80, WIDEST = 400_000;
let opened: Promise<IDBDatabase | null> | null = null;
const disk = () => (opened ??= new Promise((done) => {
  if (typeof indexedDB === "undefined") return done(null);
  try {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => done(r.result);
    r.onerror = r.onblocked = () => done(null);
  } catch { done(null); }
}));
const onDisk = async (work: (s: IDBObjectStore) => void) => { const d = await disk(); if (d) try { work(d.transaction(STORE, "readwrite").objectStore(STORE)); } catch { /* full or private: it is only a head start */ } };

const loaded: Promise<void> = typeof window === "undefined" ? Promise.resolve() : (async () => {
  const d = await disk(); if (!d) return;
  await new Promise<void>((done) => {
    try {
      const s = d.transaction(STORE).objectStore(STORE), keys = s.getAllKeys(), all = s.getAll();
      all.onerror = () => done();
      all.onsuccess = () => {
        (all.result as Kept[]).forEach((k, i) => { const url = String(keys.result[i]); if (!kept.has(url) && turn === 0 && Date.now() - k.at < 7 * DAY) kept.set(url, k); });
        done(); ears.forEach((f) => f());
      };
    } catch { done(); }
  });
})();

function keep(url: string, json: unknown) {
  if (!keepable(url) || (json as Envelope | null)?.ok !== true) return;
  const k = { json, at: Date.now() };
  kept.delete(url); kept.set(url, k);
  const old = kept.size > MOST ? kept.keys().next().value : undefined;
  if (old) kept.delete(old);
  void onDisk((s) => { if (JSON.stringify(json).length < WIDEST) s.put(k, url); if (old) s.delete(old); });
}

/** What this address said last, if it can still be shown. */
export function peek(url: string | null): Kept | null {
  const k = url ? kept.get(url) : undefined;
  return k && (!dated(url!) || sameDay(k.at)) ? k : null;
}
const day = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
const sameDay = (t: number) => Date.now() - t < 60_000 || day(t) === day(Date.now());
export const onKept = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export const keptReady = () => loaded;

/* ── asking ─────────────────────────────────────────────────────────────── */

function ask(url: string, early = false): Promise<unknown> {
  const entry: Entry = { inflight: null, value: null, at: 0, early }, mine = turn;
  const head = typeof window === "undefined" ? undefined : window.__early?.[url];
  // Handed over once, and only while the page it was fetched for is opening.
  if (head) delete window.__early![url];
  entries.set(url, entry);
  entry.inflight = (head && performance.now() < 20_000 ? head : fetch(url, { cache: "no-store" }).then((r) => r.json()))
    .then((j) => {
      entry.value = j; entry.at = Date.now(); entry.inflight = null;
      if (mine === turn) keep(url, j);
      return j;
    })
    .catch((e) => {
      // Leave no trace of a failure, so the next caller gets a real attempt.
      // Unless this one has been replaced since: that answer isn't ours to drop.
      if (entries.get(url) === entry) entries.delete(url);
      throw e;
    });
  return entry.inflight;
}

/** For anything read by more than one pane: an answer from the last few seconds will do. */
export function shareJson<T = Envelope>(url: string, maxAgeMs = FRESH_MS): Promise<T> {
  const hit = entries.get(url);
  if (hit?.inflight) return hit.inflight as Promise<T>;
  if (hit && Date.now() - hit.at < maxAgeMs) return Promise.resolve(hit.value as T);
  return ask(url) as Promise<T>;
}

/** For a page's own reading: always asked again, except that the first asker is handed what was fetched ahead for it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- as loose as the r.json() it stands in for
export function readJson<T = any>(url: string): Promise<T> {
  const hit = entries.get(url);
  if (hit?.early && (hit.inflight || Date.now() - hit.at < FRESH_MS)) { hit.early = false; return (hit.inflight ?? Promise.resolve(hit.value)) as Promise<T>; }
  return ask(url) as Promise<T>;
}

/** Ask what a page will ask, before it opens. */
export function warm(href: string): void {
  for (const url of WARM[href.split(/[?#]/)[0]] ?? []) {
    const hit = entries.get(url);
    if (hit && (hit.inflight || Date.now() - hit.at < FRESH_MS)) continue;
    ask(url, true).catch(() => {});
  }
}

/** Something changed. What was read before it is no longer true. */
export function invalidate(url?: string): void {
  if (url) { entries.delete(url); return; }
  turn++; entries.clear();
  if (typeof window !== "undefined") window.__early = undefined;
  // The day's news and the like didn't change because a habit was ticked.
  const gone = [...kept.keys()].filter(dated);
  gone.forEach((k) => kept.delete(k));
  void onDisk((s) => gone.forEach((k) => s.delete(k)));
}

/** Signing out leaves nothing on the device. */
export async function forgetAll(): Promise<void> {
  turn++; entries.clear(); kept.clear();
  const d = await disk();
  if (d) await new Promise<void>((done) => { try { const t = d.transaction(STORE, "readwrite"); t.objectStore(STORE).clear(); t.oncomplete = t.onerror = t.onabort = () => done(); } catch { done(); } });
}

/** Anything sent to the server from here on counts as a change, whether or not whoever sent it says so. */
const QUIET = /^\/api\/(chat|voice|events|ops|reminders\/tick|sitrep|brief|morning|ambient|agent|code|feeds|finance\/mentor|fill|write|home\/seen|day\/plan|auth)/;
let watching = false;
export function watchWrites(): void {
  if (watching || typeof window === "undefined") return;
  watching = true;
  let out = false;
  const real = withOffline(window.fetch.bind(window));
  window.fetch = async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    const res = await real(input, init);
    // Signed out: what was kept is no longer this browser's to show.
    if (res.ok) out = false;
    if (res.status === 401 && (kept.size || !out)) { out = true; void Promise.all([forgetAll(), offlineStore().then((s) => s.forget(false))]).catch(() => undefined); }
    if (method !== "GET" && method !== "HEAD" && res.ok) {
      const path = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (path.origin === location.origin && path.pathname.startsWith("/api/") && !QUIET.test(path.pathname)) invalidate();
    }
    return res;
  };
}
