"use client";

import { useMemo, useRef, useState } from "react";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { TZ, tzDay } from "@/lib/config";
import { useSound } from "@/features/sound/use-sound";
import type { Now } from "@/core/health/now";
import type { Sheet } from "./pen";
import type { PanelId } from "./view";

interface Task { id: string; title: string; dueAt: string | null }
interface Event { title: string; start: string; allDay?: boolean; location?: string }
interface Board { groups: { key: string; label: string; rows: { symbol: string; label: string; price: number; changePct: number }[] }[] }
const n = (v: number) => Math.round(v).toLocaleString("en-IN"), litres = (ml: number) => (ml / 1000).toFixed(2).replace(/0$/, "");
const time = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }), date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "long", day: "numeric", month: "long" }), short = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short", day: "numeric" });
const send = (url: string, method: string, body: unknown) => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.ok, () => false);

/** What each panel says, from the same places the pages read. */
export function useSheets(shown: PanelId[], minute: number, tell: (s: string) => void): Partial<Record<PanelId, Sheet>> {
  const on = (id: PanelId, url: string) => (shown.includes(id) ? url : null);
  const now = useFeed<Now>(shown.includes("today") || shown.includes("water") ? "/api/health/now" : null, { everyMs: 5 * 60_000, scopes: ["health"] }).data;
  const home = useFeed<{ tasks: Task[] }>(on("tasks", "/api/home"), { everyMs: 5 * 60_000, scopes: ["tasks"] }).data, board = useFeed<Board>(on("markets", "/api/market/board"), { everyMs: 5 * 60_000 }).data;
  // A window that only moves on at midnight, so the address stays the same all day.
  const day = tzDay(new Date(minute || Date.now())), span = useMemo(() => { const from = new Date(`${day}T00:00:00Z`).getTime(); return `/api/calendar?from=${new Date(from - 864e5).toISOString()}&to=${new Date(from + 8 * 864e5).toISOString()}`; }, [day]);
  const cal = useFeed<{ events: Event[] }>(on("next", span), { everyMs: 10 * 60_000, scopes: ["calendar"] }).data;
  const mix = useSound((s) => s.mix.name), playing = useSound((s) => s.on), [done, setDone] = useState<string[]>([]), busy = useRef(false);

  return useMemo(() => {
    const once = async (run: () => Promise<boolean>, good: string, scope: string) => { if (busy.current) return; busy.current = true; const ok = await run(); busy.current = false; tell(ok ? good : "That did not save. Try it again."); if (ok) notifyDataChanged(scope); };
    const at = new Date(minute || Date.now()), clock = minute ? time.format(at) : "", w = now?.water, tasks = (home?.tasks ?? []).slice(0, 6);
    const coming = (cal?.events ?? []).filter((e) => (e.allDay ? e.start.slice(0, 10) >= day : Date.parse(e.start) > at.getTime() - 30 * 60_000)).sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4);
    const rows = (board?.groups ?? []).flatMap((g) => g.rows).filter((r) => Number.isFinite(r.price)).slice(0, 6);
    const drink = (ml: number) => void once(() => send("/api/health/water", "POST", { ml }), `${ml} ml added`, "health");
    const tick = (t: Task) => { setDone((d) => [...d, t.id]); void once(async () => { const ok = await send(`/api/task/${t.id}`, "PATCH", { status: "done" }); if (!ok) setDone((d) => d.filter((x) => x !== t.id)); return ok; }, `Done: ${t.title}`, "tasks"); };
    const burn = now ? now.burn.total ?? now.burn.active : 0;
    const wait = (s: string, words = s) => ({ words: [words] });
    const all: Record<Exclude<PanelId, "globe">, Sheet> = {
      today: { title: "Today", tall: 440, href: "/dashboard", words: now ? [`${n(now.steps ?? 0)} steps of ${n(now.goals.steps)}`, `${n(burn)} kcal burned`, `${n(now.eaten.kcal)} kcal eaten`] : ["Adding up today"], draw: (p) => {
        p.text(clock, 34, 134, { size: 112, weight: 300 }); p.text(date.format(at), 36, 184, { size: 28, tone: "dim" }); p.line(214);
        const three: [string, string, string][] = [["Steps", now?.steps == null ? "–" : n(now.steps), now ? `of ${n(now.goals.steps)}` : ""], [now && now.burn.total === null ? "Active" : "Burned", now ? n(burn) : "–", "kcal"], ["Eaten", now ? n(now.eaten.kcal) : "–", now?.eaten.want ? `of ${n(now.eaten.want)}` : "kcal"]];
        three.forEach(([k, v, u], i) => { const x = 36 + i * 194; p.text(k, x, 264, { size: 24, tone: "dim" }); p.text(v, x, 318, { size: 48, weight: 300, max: 180 }); p.text(u, x, 352, { size: 23, tone: "dim", max: 180 }); });
        p.bar(36, 388, 568, now?.steps ? now.steps / now.goals.steps : 0);
      } },
      water: { title: "Water", tall: 270, href: "/fitness", words: w ? [`${litres(w.ml)} litres of ${litres(w.goal)}`] : ["Reading"], draw: (p) => {
        p.head("Water", w ? `${litres(w.ml)} of ${litres(w.goal)} l` : ""); p.bar(36, 98, 568, w ? w.ml / w.goal : 0);
        (w?.set.cups ?? []).slice(0, 3).forEach((c, i, l) => { const wide = (568 - (l.length - 1) * 14) / l.length; p.button(`cup${c}`, `+${c} ml`, 36 + i * (wide + 14), 150, wide, 76); });
      }, press: (id) => { const ml = Number(id.replace("cup", "")); if (ml) drink(ml); } },
      tasks: { title: "Tasks", tall: 112 + Math.max(1, tasks.length) * 72, href: "/workspace", words: tasks.length ? tasks.map((t) => t.title) : [home ? "Nothing to do" : "Reading"], draw: (p) => {
        p.head("Tasks", home ? `${home.tasks.length} open` : ""); if (!tasks.length) p.text(home ? "Nothing left. Enjoy it." : "Reading", 36, 138, { size: 27, tone: "dim" });
        tasks.forEach((t, i) => { const y = 130 + i * 72, late = t.dueAt && tzDay(t.dueAt) < day; p.tick(t.id, 58, y, 19, done.includes(t.id), { w: 592, h: 70 }); p.text(t.title, 98, y + 10, { size: 28, max: late ? 400 : 500, tone: done.includes(t.id) ? "dim" : "ink" }); if (late) p.text("late", 604, y + 9, { size: 24, tone: "down", right: true }); });
      }, press: (id) => { const t = tasks.find((x) => x.id === id); if (t && !done.includes(id)) tick(t); } },
      next: { title: "Coming up", tall: 112 + Math.max(1, coming.length) * 74, href: "/calendar", words: coming.length ? coming.map((e) => `${e.title}, ${e.allDay ? "all day" : time.format(new Date(e.start))}`) : [cal ? "Nothing this week" : "Reading"], draw: (p) => {
        p.head("Coming up"); if (!coming.length) p.text(cal ? "Nothing in the next week." : "Reading", 36, 138, { size: 27, tone: "dim" });
        coming.forEach((e, i) => { const y = 134 + i * 74, d = tzDay(e.start); p.text(e.allDay ? "all day" : time.format(new Date(e.start)), 36, y + 4, { size: 26, tone: "dim" }); p.text(e.title, 156, y + 4, { size: 28, max: d === day ? 448 : 330 }); if (d !== day) p.text(short.format(new Date(e.start)), 604, y + 4, { size: 24, tone: "dim", right: true }); });
      } },
      markets: { title: "Markets", tall: 112 + Math.max(1, rows.length) * 64, href: "/markets", words: rows.length ? rows.map((r) => `${r.label} ${r.price.toLocaleString("en-IN")}, ${r.changePct.toFixed(2)}%`) : wait(board ? "No prices just now" : "Reading").words, draw: (p) => {
        p.head("Markets"); if (!rows.length) p.text(board ? "No prices just now." : "Reading", 36, 138, { size: 27, tone: "dim" });
        rows.forEach((r, i) => { const y = 134 + i * 64; p.text(r.label, 36, y, { size: 28, max: 260 }); p.text(r.price.toLocaleString("en-IN", { maximumFractionDigits: 2 }), 460, y, { size: 28, right: true, max: 180 }); p.text(`${r.changePct > 0 ? "+" : ""}${r.changePct.toFixed(2)}%`, 604, y, { size: 26, right: true, tone: r.changePct > 0 ? "up" : r.changePct < 0 ? "down" : "dim", max: 140 }); });
      } },
      sound: { title: "Sound", tall: 250, href: "/sound", words: [`${mix}, ${playing ? "playing" : "off"}`], draw: (p) => { p.head("Sound", playing ? "playing" : ""); p.text(mix, 36, 116, { size: 30, tone: "dim" }); p.button("play", playing ? "Stop" : "Play", 36, 146, 568, 74); }, press: () => { const s = useSound.getState(); if (s.on) s.stop(); else void s.play(); } },
    };
    return all;
  }, [now, home, board, cal, mix, playing, done, minute, day, tell]);
}
