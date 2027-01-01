"use client";

/**
 * Working without a connection, as far as every page is concerned: a request
 * goes out as it always did, and when nothing answers, one that can wait is
 * kept and one that was read before is read from here.
 *
 * This part is on every page, so it is small. The keeping itself is in
 * offline-store and comes when it is first needed.
 */
type Store = typeof import("./offline-store");
let store: Store | null = null;
export const offlineStore = () => (store ? Promise.resolve(store) : import("./offline-store").then((s) => (store = s)));

export interface Line { online: boolean; waiting: number; stuck: number; signin: boolean }
const COUNT = "sage-waiting", SERVER: Line = { online: true, waiting: 0, stuck: 0, signin: false };
let line: Line = SERVER; const ears = new Set<() => void>();
export const lineNow = () => line, lineFirst = () => SERVER;
export const onLine = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
export function setLine(by: Partial<Line>): void {
  const next = { ...line, ...by };
  if ((Object.keys(next) as (keyof Line)[]).every((k) => next[k] === line[k])) return;
  line = next; try { localStorage.setItem(COUNT, `${line.waiting}.${line.stuck}`); } catch { /* private window */ }
  ears.forEach((f) => f());
}
const recall = () => { try { const [w, s] = (localStorage.getItem(COUNT) ?? "").split(".").map(Number); setLine({ waiting: w || 0, stuck: s || 0 }); } catch { /* private window */ } };

const READ = /^\/api\/(?:brain|ideas|task|task\/matrix|review|health\/gym|fitness|fitness\/routines|fitness\/pack|habits|life|home\/yours|reader|health\?days=30|note\/[\w-]{8,60}|reader\?id=[\w-]{8,60})$/;
const WRITE = /^(?:POST \/api\/(?:task|review|brain)|PUT \/api\/health\/gym|(?:PATCH|DELETE) \/api\/task\/(?!matrix$|sync$)[\w-]{8,60}|DELETE \/api\/note\/[\w-]{8,60})$/;
/** Given an id before it is sent, so that sent twice it is still one thing. */
function sign(path: string, b: Record<string, unknown>): Record<string, unknown> {
  if ((path === "/api/task" || (path === "/api/brain" && b.op === "add")) && !b.id) return { ...b, id: crypto.randomUUID() };
  return path === "/api/review" && b.id && !b.at ? { ...b, at: new Date().toISOString() } : b;
}
const LATE = Symbol(), after = (ms: number) => new Promise<typeof LATE>((ok) => setTimeout(() => ok(LATE), ms));

export let raw: typeof fetch = (...a) => fetch(...a);
export function withOffline(real: typeof fetch): typeof fetch {
  raw = real; recall(); setLine({ online: navigator.onLine });
  addEventListener("storage", (e: StorageEvent) => { if (e.key === COUNT) recall(); });
  addEventListener("offline", () => setLine({ online: false }));
  addEventListener("online", () => { setLine({ online: true }); if (line.waiting) void offlineStore().then((s) => s.send()); });
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase(), at = new URL(input instanceof Request ? input.url : String(input), location.href), path = at.pathname + at.search;
    if (at.origin !== location.origin || !path.startsWith("/api/")) return real(input, init);
    if (method === "GET" && READ.test(path)) {
      const asked = real(input, init), began = Date.now();
      try {
        // A line that is up and carries nothing is worse than none: after a while, what is here will do.
        let res = await Promise.race([asked, after(9_000)]);
        if (res === LATE) { const old = await offlineStore().then((s) => s.kept(path)).catch(() => null); if (old) { asked.catch(() => undefined); return old; } res = await asked; }
        setLine({ online: true });
        // Kept once the page has had its turn.
        if ((res as Response).ok) { const copy = (res as Response).clone(); setTimeout(() => void offlineStore().then((s) => s.saw(path, copy, began)).catch(() => undefined), 4_000); }
        return line.waiting ? await offlineStore().then((s) => s.over(path, res as Response)).catch(() => res as Response) : (res as Response);
      } catch (e) {
        if (init?.signal?.aborted) throw e;
        setLine({ online: false });
        const old = await offlineStore().then((s) => s.kept(path)).catch(() => null);
        if (old) return old;
        throw e;
      }
    }
    if (!WRITE.test(`${method} ${path}`) || (init?.body != null && typeof init.body !== "string")) return real(input, init);
    let body: Record<string, unknown> | null = null;
    try { body = init?.body ? sign(path, JSON.parse(init.body as string)) : null; } catch { return real(input, init); }
    const keep = async () => { const r = await offlineStore().then((s) => s.keep(method, path, body)).catch(() => null); if (r) return r; throw new TypeError("Nothing answered, and it could not be kept."); };
    // Behind what is already waiting, or a task could be finished before it exists.
    if (!navigator.onLine || line.waiting) { const r = await offlineStore().then((s) => s.keep(method, path, body)).catch(() => null); return r ?? real(input, body ? { ...init, body: JSON.stringify(body) } : init); }
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 20_000);
    init?.signal?.addEventListener("abort", () => stop.abort());
    try { return await real(input, { ...init, ...(body ? { body: JSON.stringify(body) } : {}), signal: stop.signal }); }
    catch (e) { if (init?.signal?.aborted) throw e; setLine({ online: navigator.onLine && stop.signal.aborted }); return keep(); }
    finally { clearTimeout(timer); }
  };
}
