"use client";

import { create } from "zustand";
import { articleUrl, drawUrl, nameOf, readArticles, type Plan } from "@/core/picture";
import { photoFrom } from "./photo";

/** One that was asked for, and where it came from. */
export interface Asked { id: string; ask: string; name: string; photo: string; from: "drawn" | "photo"; credit: string; href?: string; /** There is only the one of these to be had. */ only?: boolean }

const KEY = "sage-asked", MOST = 10;
const read = (): Asked[] => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((a) => a && typeof a.id === "string" && typeof a.name === "string" && typeof a.photo === "string" && a.photo.startsWith("data:image/")).slice(0, MOST) : []; } catch { return []; } };
/** As many as there is room for, newest first. */
const write = (all: Asked[]) => { for (let n = all.length; n >= 0; n--) try { localStorage.setItem(KEY, JSON.stringify(all.slice(0, n))); return; } catch { /* one fewer */ } };

interface State { list: Asked[]; /** What is being made, and what is being done about it. */ busy: { ask: string; name: string; doing: string } | null; error: string }
export const useAsked = create<State>(() => ({ list: [], busy: null, error: "" }));
const set = useAsked.setState;
let loaded = false;
export function loadAsked() { if (!loaded) { loaded = true; set({ list: read() }); } }
export function forget(id: string) { const list = useAsked.getState().list.filter((a) => a.id !== id); set({ list }); write(list); }
const same = (a: string, b: string) => nameOf(a).toLowerCase() === nameOf(b).toLowerCase();
export const madeOf = (ask: string) => useAsked.getState().list.find((a) => same(a.ask, ask));

class Later extends Error { constructor(public secs: number) { super("later"); } }
const wait = (ms: number, stop: AbortSignal) => new Promise<void>((ok, no) => { const t = setTimeout(ok, ms); stop.addEventListener("abort", () => { clearTimeout(t); no(new Error("stopped")); }, { once: true }); });
/** Straight from this browser, with nothing on it that says who is asking. */
const get = (url: string, stop: AbortSignal, ms: number) => fetch(url, { signal: AbortSignal.any([stop, AbortSignal.timeout(ms)]), credentials: "omit", referrerPolicy: "no-referrer" });
const picture = async (r: Response) => { const b = await r.blob(); if (!r.ok || !b.type.startsWith("image/") || b.size < 900) throw new Error("no picture"); return b; };

async function draw(p: Plan, stop: AbortSignal): Promise<Partial<Asked>> {
  const r = await get(drawUrl(p.see, Math.floor(Math.random() * 1e6)), stop, 45_000);
  // It gives one a minute for nothing, and says when the next is.
  if (r.status === 402 || r.status === 429) throw new Later(Math.min(60, Math.max(5, Number(r.headers.get("retry-after")) || 45)));
  return { photo: await photoFrom(await picture(r), { on: "black" }), from: "drawn", credit: `${p.name}, drawn by Pollinations AI` };
}
async function look(p: Plan, stop: AbortSignal): Promise<Partial<Asked>> {
  if (!p.article && p.person) throw new Error("nobody known by that name");
  // A person by their exact name or not at all. Anything else can be looked for.
  for (const exact of p.person ? [true] : p.article ? [true, false] : [false]) {
    const found = readArticles(await get(articleUrl(exact ? p.article : p.article || p.name, exact), stop, 9_000).then((r) => (r.ok ? r.json() : null)).catch(() => null))[0];
    if (found) return { photo: await photoFrom(await picture(await get(found.src, stop, 15_000)), { on: "photo" }), from: "photo", credit: `${found.title}, from Wikipedia`, href: found.href, only: p.person };
  }
  throw new Error("no picture");
}

let on: AbortController | null = null;
export function stopBecoming() { on?.abort(); on = null; set({ busy: null }); }

/**
 * Makes a picture of anything. `other` asks for it from wherever the last one
 * didn't come from. Resolves to nothing if it was overtaken or couldn't.
 */
export async function become(ask: string, { other }: { other?: Asked["from"] } = {}): Promise<Asked | null> {
  loadAsked();
  ask = ask.replace(/\s+/g, " ").trim().slice(0, 200); if (ask.length < 2) return null;
  const had = other ? null : madeOf(ask);
  if (had) { stopBecoming(); set({ error: "" }); return had; }
  on?.abort(); const me = (on = new AbortController()), { signal } = me;
  const say = (doing: string, name = useAsked.getState().busy?.name ?? nameOf(ask)) => { if (on === me) set({ busy: { ask, name, doing } }); };
  set({ error: "" }); say("Thinking what it looks like");
  try {
    const j = await fetch("/api/picture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ask }), signal }).then((r) => r.json());
    if (!j?.ok) throw new Error(j?.error || "That could not be read. Try it again.");
    const plan = j.data as Plan;
    const first = other ? (other === "drawn" ? "photo" : "draw") : plan.first;
    const ways: ("draw" | "photo")[] = plan.person ? ["photo"] : first === "photo" ? ["photo", "draw"] : ["draw", "photo"];
    let got: Partial<Asked> | null = null, later = 0;
    for (const w of ways) {
      say(w === "draw" ? `Drawing ${plan.name}` : `Finding ${plan.name}`, plan.name);
      try { got = await (w === "draw" ? draw : look)(plan, signal); break; } catch (e) { if (signal.aborted) return null; if (e instanceof Later) later = e.secs; }
    }
    if (!got && later) {
      for (let s = later + 1; s > 0; s--) { say(`Next drawing in ${s} s`, plan.name); await wait(1000, signal); }
      say(`Drawing ${plan.name}`, plan.name); got = await draw(plan, signal).catch(() => null);
    }
    if (signal.aborted) return null;
    if (!got?.photo) throw new Error(plan.person ? `There is no free photograph of ${plan.name} to use.` : `No picture of ${plan.name} came back. Try saying it another way.`);
    const made = { ...got, id: Date.now().toString(36), ask, name: plan.name } as Asked, list = [made, ...useAsked.getState().list.filter((a) => !same(a.ask, ask))].slice(0, MOST);
    set({ list, busy: null }); write(list); on = null;
    return made;
  } catch (e) {
    if (signal.aborted) return null;
    on = null; set({ busy: null, error: e instanceof Error && e.name !== "TypeError" ? e.message : "There is no connection to draw with." });
    return null;
  }
}
