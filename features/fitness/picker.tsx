"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Plus, X } from "lucide-react";
import { MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import { CATALOGUE, findLifts } from "@/core/fitness/catalogue";
import { KITS } from "@/core/fitness/moves";

const MUSCLES = [...new Set(CATALOGUE.map((l) => l.muscle))].sort((a, b) => MUSCLE_NAMES[a].localeCompare(MUSCLE_NAMES[b]));
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const kit = Object.fromEntries(KITS);

/** Every lift there is, yours at the top, and a way to add one there isn't. */
export function Picker({ yours, pick, close, title = "Add a lift" }: { yours: string[]; pick: (name: string, on?: Muscle) => void; close: () => void; title?: string }) {
  const box = useRef<HTMLDialogElement>(null), [q, setQ] = useState(""), [m, setM] = useState<Muscle | "">(""), [own, setOwn] = useState<Muscle | "">("");
  useEffect(() => { const d = box.current; d?.showModal(); return () => d?.close(); }, []);
  const found = useMemo(() => findLifts(q, m, yours), [q, m, yours]), name = q.trim().replace(/\s+/g, " "), known = found.some((l) => l.name.toLowerCase() === name.toLowerCase()), for_ = own || m;
  return (
    <dialog ref={box} className="gx-pick" aria-label={title} onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div>
        <header><h2>{title}</h2><button type="button" className="act icon" onClick={close} aria-label="Close"><X aria-hidden /></button></header>
        <div className="gx-find"><input className="fld" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search, like incline or hamstrings" aria-label="Search the lifts" maxLength={60} /><select className="fld" value={m} onChange={(e) => setM(e.target.value as Muscle | "")} aria-label="Muscle"><option value="">Every muscle</option>{MUSCLES.map((x) => <option key={x} value={x}>{cap(MUSCLE_NAMES[x])}</option>)}</select></div>
        <ul tabIndex={-1}>{found.slice(0, 120).map((l) => <li key={l.name}><button type="button" onClick={() => pick(l.name)}><span>{l.name}</span><small>{cap(MUSCLE_NAMES[l.muscle])}{l.yours ? ", done before" : `, ${kit[l.kit].toLowerCase()}`}</small></button></li>)}{!found.length && <li className="k-note">Nothing by that name. Make it your own below.</li>}</ul>
        {name && !known && <footer><label>“{name.slice(0, 60)}” works<select className="fld" value={for_} onChange={(e) => setOwn(e.target.value as Muscle | "")}><option value="">which muscle?</option>{MUSCLES.map((x) => <option key={x} value={x}>{cap(MUSCLE_NAMES[x])}</option>)}</select></label><button type="button" className="act go" disabled={!for_} onClick={() => pick(name[0].toUpperCase() + name.slice(1, 60), for_ || undefined)}><Plus aria-hidden /> Add my own</button></footer>}
      </div>
    </dialog>
  );
}
