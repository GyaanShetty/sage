"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUp, ArrowUpRight, EyeOff, Globe2, GripVertical, Layers3, LayoutDashboard, Maximize2, Mountain, Plus, RotateCcw, Waypoints } from "lucide-react";
import {
  DEFAULT_LAYOUT, moveTile, nudgeTile, paintTile, resizeTile, showTile, SLABS, tileDef, type Placed,
} from "@/core/home/layout";
import type { Home, Ontology } from "@/core/home/read";
import { greeting, sayNext, sayTasks } from "@/core/home/say";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { usePulse } from "@/features/pulse/use-pulse";
import { GraphLens } from "./lens/graph";
import { GlobeLens } from "./lens/globe";
import { StackLens } from "./lens/stack";
import { TerrainLens } from "./lens/terrain";
import { Strip } from "./strip";
import { TILE_VIEWS } from "./tiles";
import { Wire } from "./wire";
import "./home.css";

const LENSES = [
  { id: "web", name: "Everything", about: "Direction is what it is. Distance is how long ago.", icon: Waypoints },
  { id: "stack", name: "Machine", about: "SAGE taken apart. Red is broken.", icon: Layers3 },
  { id: "globe", name: "Earth", about: "Day and night now, and this week's earthquakes.", icon: Globe2 },
  { id: "land", name: "Rhythm", about: "Half a year of you, by the hour of the day.", icon: Mountain },
] as const;
type Lens = (typeof LENSES)[number]["id"];
type Mode = "ask" | "task" | "note" | "find";
const MODES: { id: Mode; name: string; hint: string }[] = [
  { id: "ask", name: "Ask", hint: "Ask SAGE anything" },
  { id: "task", name: "Task", hint: "Add a task" },
  { id: "note", name: "Note", hint: "Write a note" },
  { id: "find", name: "Find", hint: "Find it in the picture" },
];
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

export function HomeView() {
  const router = useRouter();
  const still = useReducedMotion();
  const [round, setRound] = useState(0);
  const home = useFeed<Home>(`/api/home?r=${round}`, { everyMs: 60_000, scopes: ["tasks", "memory"] });
  const map = useFeed<Ontology>("/api/ontology", { everyMs: 5 * 60_000, scopes: ["tasks", "memory", "habits", "finance", "expenses"] });
  const next = useFeed<{ sitrep: { nextEventAt: string | null; nextEventTitle: string | null } }>("/api/sitrep/live", { everyMs: 60_000 });
  const { pulse } = usePulse(1200);
  const [lens, setLensRaw] = useState<Lens>("web");
  const [mode, setMode] = useState<Mode>("ask");
  const [text, setText] = useState("");
  const [said, setSaid] = useState<{ text: string; bad?: boolean } | null>(null);
  const [editing, setEditing] = useState(false);
  const [mine, setMine] = useState<Placed[] | null>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [drag, setDrag] = useState<string | null>(null);
  const box = useRef<HTMLInputElement>(null);
  const reload = useCallback(() => setRound((n) => n + 1), []);

  const setLens = useCallback((l: Lens) => {
    setLensRaw(l); sound.tick();
    try { localStorage.setItem("sage-lens", l); } catch { /* it opens on the first one */ }
  }, []);
  useEffect(() => {
    try { const l = localStorage.getItem("sage-lens"); if (LENSES.some((x) => x.id === l)) setLensRaw(l as Lens); } catch { /* same */ }
  }, []);

  /* ── the board ── */
  const layout = mine ?? home.data?.layout ?? DEFAULT_LAYOUT;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const change = useCallback((to: Placed[]) => {
    setMine(to);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const r = await fetch("/api/home", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ layout: to }) }).then((x) => x.json()).catch(() => null);
      setUnsaved(!r?.ok);
    }, 500);
  }, []);
  const now = useRef(layout);
  now.current = layout;

  useEffect(() => {
    if (!drag) return;
    let over = "";
    const move = (e: PointerEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-tile]");
      const id = el?.dataset.tile;
      if (!id || id === drag) { over = ""; return; }
      // Once per tile crossed. Without this the two swap back and forth under a still pointer.
      if (id === over) return;
      over = id;
      const shown = now.current.filter((p) => !p.hidden).map((p) => p.id);
      const later = shown.indexOf(id) > shown.indexOf(drag);
      change(moveTile(now.current, drag, later ? shown[shown.indexOf(id) + 1] ?? null : id));
    };
    const up = () => setDrag(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [drag, change]);

  /* ── keys ── */
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setEditing(false); return; }
      if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= LENSES.length) setLens(LENSES[n - 1].id);
      else if (e.key === "e") setEditing((v) => !v);
      else if (e.key === "n") { e.preventDefault(); setMode("task"); box.current?.focus(); }
      else if (e.key === "/") { e.preventDefault(); box.current?.focus(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [setLens]);

  const send = async () => {
    const t = text.trim();
    if (!t || mode === "find") return;
    if (mode === "ask") { router.push(`/chat?ask=${encodeURIComponent(t)}`); return; }
    const r = await fetch(mode === "task" ? "/api/task" : "/api/note", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(mode === "task" ? { title: t } : { title: t.slice(0, 80), content: t }),
    }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setSaid({ text: "Not saved. It is still in the box.", bad: true }); return; }
    sound.tick(); setText(""); setSaid({ text: mode === "task" ? "Task added" : "Note saved" });
    notifyDataChanged("tasks"); reload();
  };
  useEffect(() => { if (!said || said.bad) return; const id = setTimeout(() => setSaid(null), 3500); return () => clearTimeout(id); }, [said]);

  const s = next.data?.sitrep;
  const day = home.data?.day;
  const sentence = useMemo(() => {
    if (!day) return null;
    const ev = !s ? undefined : s.nextEventAt && s.nextEventTitle ? { title: s.nextEventTitle, inMin: Math.round((Date.parse(s.nextEventAt) - Date.now()) / 60_000) } : null;
    const full = { ...day, next: ev, eventsLeft: 0 };
    return { hello: greeting(day.hour), tasks: sayTasks(full), next: sayNext(full) };
  }, [day, s]);
  const current = LENSES.find((l) => l.id === lens)!;
  const shown = layout.filter((p) => !p.hidden), shelf = layout.filter((p) => p.hidden);

  return (
    <div className="hm">
      <section className="hl" data-lens={lens}>
        <div className="hl-stage">
          {lens === "globe" ? <GlobeLens />
            : !map.data ? <p className="hl-none">{map.failed ? "The picture could not be drawn. The database did not answer." : ""}</p>
            : lens === "web" ? <GraphLens data={map.data} find={mode === "find" ? text : ""} />
            : lens === "land" ? <TerrainLens data={map.data} />
            : <StackLens data={map.data} pulse={pulse} />}
        </div>
        <div className="hl-say">
          <h1>
            <span>{sentence ? `${sentence.hello}.` : home.failed ? "SAGE cannot reach its memory." : "One moment."}</span>{" "}
            {sentence?.tasks} {sentence?.next}
          </h1>
          <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <div className="hl-modes" role="radiogroup" aria-label="What this box does">
              {MODES.map((m) => <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} onClick={() => { setMode(m.id); if (m.id === "find") setLens("web"); box.current?.focus(); }}>{m.name}</button>)}
            </div>
            <div className="hl-box">
              <input ref={box} value={text} onChange={(e) => setText(e.target.value)} placeholder={MODES.find((m) => m.id === mode)!.hint} aria-label={MODES.find((m) => m.id === mode)!.hint} />
              <button type="submit" disabled={!text.trim() || mode === "find"} aria-label="Send"><ArrowUp size={18} aria-hidden /></button>
            </div>
            {said && <p className={said.bad ? "bad" : ""} role="status">{said.text}</p>}
          </form>
        </div>
        <div className="hl-lenses">
          <div role="tablist" aria-label="Picture">
            {LENSES.map((l) => <button key={l.id} role="tab" aria-selected={l.id === lens} onClick={() => setLens(l.id)}><l.icon size={17} strokeWidth={1.75} aria-hidden /><span>{l.name}</span></button>)}
          </div>
          <p>{current.about}</p>
        </div>
      </section>

      <Strip home={home.data} data={map.data} />

      <section className={`bord${editing ? " editing" : ""}`} aria-label="Board">
        <header>
          <h2>Board</h2>
          {unsaved && <p role="alert">The arrangement was not saved.</p>}
          {editing && <button onClick={() => change(DEFAULT_LAYOUT.map((p) => ({ ...p })))}><RotateCcw size={15} aria-hidden />Start over</button>}
          <button aria-pressed={editing} onClick={() => { setEditing((v) => !v); sound.tick(); }}><LayoutDashboard size={15} aria-hidden />{editing ? "Done" : "Arrange"}</button>
        </header>
        <div className="bord-g">
          {shown.map((p) => {
            const def = tileDef(p.id), T = TILE_VIEWS[p.id];
            if (!def || !T) return null;
            return (
              <motion.article
                key={p.id} layout={!still} transition={{ type: "spring", stiffness: 420, damping: 38 }}
                className={`tl ${p.slab}${drag === p.id ? " held" : ""}`} data-tile={p.id} data-size={p.size} aria-label={def.name}
              >
                <header>
                  <h3>{def.name}</h3>
                  {!editing && T.href && <Link href={T.href} aria-label={`Open ${def.name}`}><ArrowUpRight size={17} strokeWidth={1.75} aria-hidden /></Link>}
                </header>
                <div className="tl-in" inert={editing}><T.view home={home.data} size={p.size} slab={p.slab} reload={reload} /></div>
                {editing && (
                  <div className="tl-edit">
                    <button
                      className="grip" aria-label={`Move ${def.name}. Arrow keys move it.`}
                      onPointerDown={(e) => { e.preventDefault(); (e.target as HTMLElement).releasePointerCapture?.(e.pointerId); setDrag(p.id); sound.tick(); }}
                      onKeyDown={(e) => {
                        const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : 0;
                        if (step) { e.preventDefault(); change(nudgeTile(layout, p.id, step)); }
                      }}
                    ><GripVertical size={22} aria-hidden /></button>
                    <div>
                      <button onClick={() => change(resizeTile(layout, p.id))} aria-label={`Resize ${def.name}`} title="Next size"><Maximize2 size={16} aria-hidden /></button>
                      <button onClick={() => change(showTile(layout, p.id, false))} aria-label={`Take ${def.name} off the board`} title="Take off"><EyeOff size={16} aria-hidden /></button>
                      <span role="radiogroup" aria-label="Colour">{SLABS.map((c) => <button key={c} role="radio" aria-checked={p.slab === c} aria-label={c} className={`sw ${c}`} onClick={() => change(paintTile(layout, p.id, c))} />)}</span>
                    </div>
                  </div>
                )}
              </motion.article>
            );
          })}
        </div>
        {editing && shelf.length > 0 && (
          <div className="bord-s">
            {shelf.map((p) => { const d = tileDef(p.id)!; return <button key={p.id} onClick={() => change(showTile(layout, p.id, true))}><Plus size={16} aria-hidden /><b>{d.name}</b><span>{d.about}</span></button>; })}
          </div>
        )}
      </section>

      <Wire />
    </div>
  );
}
