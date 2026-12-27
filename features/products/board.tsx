"use client";

import { useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, Trash2 } from "lucide-react";
import { Box } from "@/components/page";
import { LANES, type Card, type Lane, type Work } from "@/core/products";
import { sound } from "@/lib/sound";

const TITLES: Record<Lane, string> = { now: "Doing now", next: "Next", later: "Some day", done: "Done" };
const SIZE = ["", "small", "medium", "large"];

/** What's wrong and what's wanted, in the order worth doing. Drag a card, or use its arrows. */
export function Board({ of, hover, setHover, put, drop }: { of: Card; hover: string | null; setHover: (id: string | null) => void; put: (w: Partial<Work>) => Promise<boolean>; drop: (w: Work) => void }) {
  const [title, setTitle] = useState(""), [what, setWhat] = useState<"issue" | "idea">("issue"), [gain, setGain] = useState(2), [effort, setEffort] = useState(2), [busy, setBusy] = useState(false), [over, setOver] = useState<Lane | null>(null), [drag, setDrag] = useState<string | null>(null);
  const list = of.work.filter((w) => w.what !== "release"), open = list.filter((w) => w.lane !== "done").length;
  const add = async (e: FormEvent) => { e.preventDefault(); if (!title.trim()) return; setBusy(true); if (await put({ product: of.id, title, what, gain, effort, lane: what === "issue" ? "now" : "next" })) { setTitle(""); sound.blip(); } setBusy(false); };
  return (
    <Box title="Board" n={open ? `${open} open, best value first` : undefined} className="pd-board">
      <form onSubmit={(e) => void add(e)}>
        <div className="pick" role="group" aria-label="Issue or idea">{(["issue", "idea"] as const).map((x) => <button key={x} type="button" aria-pressed={what === x} onClick={() => setWhat(x)}>{x === "issue" ? "Issue" : "Idea"}</button>)}</div>
        <input className="fld" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} placeholder={what === "issue" ? "What is broken?" : "What would make it better?"} aria-label="What it is" />
        <label>Gain<select className="fld" value={gain} onChange={(e) => setGain(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{SIZE[n]}</option>)}</select></label>
        <label>Effort<select className="fld" value={effort} onChange={(e) => setEffort(Number(e.target.value))}>{[1, 2, 3].map((n) => <option key={n} value={n}>{SIZE[n]}</option>)}</select></label>
        <button className="act go" disabled={busy || !title.trim()}>Add</button>
      </form>
      <div className="pd-lanes">
        {LANES.map((lane, k) => {
          const mine = list.filter((w) => w.lane === lane), shown = lane === "done" ? [...mine].sort((a, b) => (b.done ?? "").localeCompare(a.done ?? "")).slice(0, 8) : mine;
          return (
            <section key={lane} className={over === lane ? "over" : ""} aria-label={TITLES[lane]}
              onDragOver={(e) => { e.preventDefault(); setOver(lane); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(null); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); const w = list.find((x) => x.id === drag); setDrag(null); if (w && w.lane !== lane) { sound.detent(); void put({ id: w.id, lane }); } }}>
              <h3>{TITLES[lane]}<span>{mine.length || ""}</span></h3>
              <ul>{shown.map((w) => (
                <li key={w.id} draggable onDragStart={(e) => { setDrag(w.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", w.title); }} onDragEnd={() => { setDrag(null); setOver(null); }}
                  onPointerEnter={() => setHover(w.id)} onPointerLeave={() => setHover(null)} className={`${w.what}${hover === w.id ? " on" : ""}${drag === w.id ? " held" : ""}`}>
                  <p>{w.title}</p>
                  <div><span>{w.what === "issue" ? "Issue" : "Idea"}, {SIZE[w.gain]} gain, {SIZE[w.effort]} effort</span>
                    <button disabled={k === 0} onClick={() => void put({ id: w.id, lane: LANES[k - 1] })} aria-label={k ? `Move ${w.title} to ${TITLES[LANES[k - 1]]}` : "First column"}><ArrowLeft aria-hidden /></button>
                    <button disabled={k === LANES.length - 1} onClick={() => void put({ id: w.id, lane: LANES[k + 1] })} aria-label={k < LANES.length - 1 ? `Move ${w.title} to ${TITLES[LANES[k + 1]]}` : "Last column"}><ArrowRight aria-hidden /></button>
                    <button onClick={() => drop(w)} aria-label={`Remove ${w.title}`}><Trash2 aria-hidden /></button></div>
                </li>
              ))}</ul>
            </section>
          );
        })}
      </div>
    </Box>
  );
}
