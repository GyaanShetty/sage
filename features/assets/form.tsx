"use client";

import { SayBox } from "@/features/add/say-box";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Box } from "@/components/page";
import { GROUPS, KINDS, kindAt, type Field, type Item } from "@/core/assets";
import { sound } from "@/lib/sound";
import { ask } from "@/lib/ask";

type Values = Record<string, string>;
export type Draft = Partial<Item> & { kind?: string };

const NAMES: Record<string, string> = { bank: "Savings account", fd: "Emergency deposit", device: "Laptop", vehicle: "Scooter", insurance: "Health insurance", sub: "Music", loan: "Education loan", fund: "Index fund", gold: "Chain", card: "Credit card" };

/** One form for every kind of thing. What it asks for comes from the kind. */
export function AssetForm({ draft, close, saved }: { draft: Draft; close: () => void; saved: (name: string) => void }) {
  const [kind, setKind] = useState(draft.kind ?? ""), [v, setV] = useState<Values>(() => Object.fromEntries(Object.entries(draft).filter(([, x]) => x !== undefined && typeof x !== "object").map(([k, x]) => [k, String(x)])));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), box = useRef<HTMLDivElement>(null), k = kindAt(kind);
  useEffect(() => { box.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); if (k) box.current?.querySelector<HTMLInputElement>("input")?.focus({ preventScroll: true }); }, [k]);
  const set = (key: string) => (x: string) => setV((was) => ({ ...was, [key]: x }));
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await ask("/api/assets", { ...v, kind, ...(draft.id ? { id: draft.id } : {}) }); sound.chime(); saved(v.name); } catch (x) { setErr((x as Error).message); sound.error(); } finally { setBusy(false); }
  };

  return (
    <div ref={box}>
      <Box className="as-form">
        <header><h2>{draft.id ? `Change ${draft.name}` : k ? k.label : "What is it?"}</h2>{k && !draft.id && <button className="act" type="button" onClick={() => setKind("")}>Something different</button>}<button className="act icon" type="button" onClick={close} aria-label="Close"><X aria-hidden /></button></header>
        {!draft.id && <SayBox form="asset" place="FD of 50,000 at 7.1% in SBI till March, or a photo of the bill" onFill={([i]) => { const got = Object.fromEntries(Object.entries(i.values).map(([k, x]) => [k, String(x)])) as Values; if (got.kind) setKind(got.kind); setV((was) => ({ ...was, ...got })); }} />}
        {!k ? (
          <div className="as-kinds">{GROUPS.map((g) => <div key={g.id}><h3>{g.title}</h3><p>{g.about}</p>{KINDS.filter((x) => x.group === g.id).map((x) => <button key={x.id} type="button" onClick={() => { setKind(x.id); sound.blip(); }}>{x.label}</button>)}</div>)}</div>
        ) : (
          <form onSubmit={(e) => void save(e)}>
            <label>Name<input className="fld" value={v.name ?? ""} onChange={(e) => set("name")(e.target.value)} required maxLength={80} placeholder={NAMES[kind] ?? k.label} /></label>
            {k.fields.map((f) => <Ask key={f.key} f={f} v={v[f.key] ?? ""} set={set(f.key)} named={(n) => setV((was) => (was.name ? was : { ...was, name: n }))} />)}
            <label className="wide">Note<input className="fld" value={v.note ?? ""} onChange={(e) => set("note")(e.target.value)} maxLength={500} placeholder="Where the papers are, who to call" /></label>
            <div className="wide as-go"><button className="act go" disabled={busy}>{busy && <i className="spin-b" />}{draft.id ? "Save" : `Add ${v.name?.trim() || "it"}`}</button>{err && <p className="as-err" role="alert">{err}</p>}</div>
          </form>
        )}
      </Box>
    </div>
  );
}

function Ask({ f, v, set, named }: { f: Field; v: string; set: (x: string) => void; named: (n: string) => void }) {
  if (f.type === "fund") return <Fund f={f} v={v} set={set} named={named} />;
  const label = `${f.label}${f.type === "rate" ? ", % a year" : f.type === "money" ? ", ₹" : ""}`;
  if (f.type === "pick") return <label>{label}<select className="fld" value={v || String(f.otherwise ?? f.options![0][0])} onChange={(e) => set(e.target.value)}>{f.options!.map(([n, l]) => <option key={n} value={n}>{l}</option>)}</select></label>;
  return (
    <label>{label}{!f.need && <i> optional</i>}
      <input className="fld" type={f.type === "date" ? "date" : "text"} inputMode={f.type === "date" || f.type === "text" ? undefined : "decimal"} value={v} onChange={(e) => set(e.target.value)} required={f.need} placeholder={f.hint ?? (f.otherwise !== undefined ? String(f.otherwise) : undefined)} />
    </label>
  );
}

function Fund({ f, v, set, named }: { f: Field; v: string; set: (x: string) => void; named: (n: string) => void }) {
  const [q, setQ] = useState(""), [hits, setHits] = useState<{ code: string; name: string }[] | null>(null), [name, setName] = useState(v ? `Scheme ${v}` : "");
  useEffect(() => {
    if (q.trim().length < 3) { setHits(null); return; }
    let live = true;
    const t = setTimeout(() => ask<{ code: string; name: string }[]>(`/api/assets?fund=${encodeURIComponent(q.trim())}`).then((h) => live && setHits(h), () => live && setHits([])), 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <div className="wide as-fund">
      <label>{f.label}<input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder={name || "Type part of the fund's name"} required={!v} /></label>
      {v && !hits && <p>{name}</p>}
      {hits && (hits.length ? <ul>{hits.map((h) => <li key={h.code}><button type="button" aria-pressed={v === h.code} onClick={() => { set(h.code); setName(h.name); named(h.name.split(/ - /)[0].slice(0, 80)); setQ(""); setHits(null); }}>{h.name}</button></li>)}</ul> : <p>No scheme by that name.</p>)}
    </div>
  );
}
