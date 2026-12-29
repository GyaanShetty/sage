"use client";

import { create } from "zustand";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";

/**
 * One focus timer for the whole app.
 *
 * It used to live inside a tile, so leaving the page stopped anybody watching
 * it and nothing was logged at the end. The end time is kept in the browser,
 * so a reload does not kill it either.
 */
const KEY = "sage-focus";
interface Run { ends: number; mins: number; subject: string; name: string }
interface Focus {
  run: Run | null; said: string;
  /** Pick up what the browser remembers, here or in another tab. */
  wake: () => void;
  start: (mins: number, subject?: string, name?: string) => void;
  more: (mins: number) => void;
  /** Kept, the whole minutes already done are logged. */
  stop: (keep?: boolean) => void;
  finish: () => void;
}
const held = (): Run | null => { try { const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Run> | null; return r?.ends && r.mins ? { ends: r.ends, mins: r.mins, subject: r.subject ?? "", name: r.name ?? "" } : null; } catch { return null; } };
const hold = (r: Run | null) => { try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* a private window: it runs until reload */ } };

export const useFocus = create<Focus>((set, get) => {
  const log = async (r: Run, minutes: number) => {
    const s = `${minutes} minute${minutes === 1 ? "" : "s"}`;
    if (!r.subject) { set({ said: `${s} done.` }); return; }
    const j = await fetch("/api/study", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "session", subjectId: r.subject, session: { minutes } }) }).then((x) => x.json()).catch(() => null);
    set({ said: j?.ok ? `${s} logged${r.name ? ` to ${r.name}` : ""}.` : `${s} done, but not logged.` });
    if (j?.ok) notifyDataChanged("study");
  };
  return {
    run: null, said: "",
    wake: () => { const r = held(); const now = get().run; if (r?.ends !== now?.ends) set({ run: r }); },
    start: (mins, subject = "", name = "") => { const run = { ends: Date.now() + mins * 60_000, mins, subject, name }; hold(run); set({ run, said: "" }); sound.tick(); },
    more: (mins) => { const r = get().run; if (!r) return; const run = { ...r, ends: r.ends + mins * 60_000, mins: r.mins + mins }; hold(run); set({ run }); sound.tick(); },
    stop: (keep = true) => {
      const r = get().run; if (!r) return;
      hold(null); set({ run: null, said: "" });
      const did = Math.floor((r.mins * 60_000 - Math.max(0, r.ends - Date.now())) / 60_000);
      if (keep && did >= 1) void log(r, did);
    },
    finish: () => {
      const r = get().run; if (!r) return;
      // Two tabs see the end together. Whoever clears it first logs it.
      const mine = held()?.ends === r.ends || !navigator.cookieEnabled;
      hold(null); set({ run: null });
      if (mine) { sound.chime(); void log(r, r.mins); }
    },
  };
});

export const sayLeft = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };
