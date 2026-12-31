"use client";

import { Lines } from "@/components/skeleton";
import { SayBox } from "@/features/add/say-box";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { X } from "lucide-react";
import { Box } from "@/components/page";
import { SORTS, STAGES, type Product } from "@/core/products";
import { agoSaid } from "@/lib/ago";
import { ask } from "@/lib/ask";
import { sound } from "@/lib/sound";

export type Draft = Partial<Product>;
const STAGE_SAYS: Record<string, string> = { idea: "Only an idea", building: "Being built", live: "Out there", paused: "Paused", retired: "Retired" };

export function ProductForm({ draft, close, saved }: { draft: Draft; close: () => void; saved: (name: string, id: string) => void }) {
  const [v, setV] = useState<Record<string, string>>(() => ({ sort: "app", stage: "live", ...Object.fromEntries(Object.entries(draft).filter(([, x]) => x !== undefined).map(([k, x]) => [k, String(x)])) }));
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);
  const f = (key: string, more: React.InputHTMLAttributes<HTMLInputElement> = {}) => <input className="fld" value={v[key] ?? ""} onChange={(e) => setV({ ...v, [key]: e.target.value })} {...more} />;
  const save = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { const r = await ask<{ id: string }>("/api/products", { ...v, ...(draft.id ? { id: draft.id } : {}) }); sound.chime(); saved(v.name, r.id); } catch (x) { setErr((x as Error).message); sound.error(); } finally { setBusy(false); }
  };
  const goods = v.sort === "goods", web = v.sort === "app" || v.sort === "content";
  return (
    <Box className="pd-form">
      <header><h2>{draft.id ? `Change ${draft.name}` : "A product you make or sell"}</h2><button className="act icon" type="button" onClick={close} aria-label="Close"><X aria-hidden /></button></header>
      {!draft.id && <SayBox form="product" place="Notes app for students, still being built, at notes.example.com" onFill={([i]) => setV((was) => ({ ...was, ...Object.fromEntries(Object.entries(i.values).map(([k, x]) => [k, String(x)])) }))} />}
      <div className="pick" role="group" aria-label="What sort of thing">{SORTS.map((s) => <button key={s.id} type="button" aria-pressed={v.sort === s.id} onClick={() => setV({ ...v, sort: s.id })}>{s.label}</button>)}</div>
      <form onSubmit={(e) => void save(e)}>
        <label>Name<input ref={first} className="fld" value={v.name ?? ""} onChange={(e) => setV({ ...v, name: e.target.value })} required maxLength={60} /></label>
        <label>Where it is<select className="fld" value={v.stage} onChange={(e) => setV({ ...v, stage: e.target.value })}>{STAGES.map((s) => <option key={s} value={s}>{STAGE_SAYS[s]}</option>)}</select></label>
        <label className="two">In a line, what it is{f("about", { maxLength: 300 })}</label>
        <label>Address{f("url", { inputMode: "url", placeholder: web ? "so it can be checked" : "optional" })}</label>
        {web && <label>GitHub repository{f("repo", { placeholder: "owner/name", autoCapitalize: "off", spellCheck: false })}</label>}
        <label>Price, ₹{f("price", { inputMode: "decimal", placeholder: "optional" })}</label>
        <label>{goods ? "Costs you, each, ₹" : "Costs you per sale, ₹"}{f("cost", { inputMode: "decimal", placeholder: "optional" })}</label>
        {goods && <label>Warn me at, in stock{f("reorder", { inputMode: "numeric", placeholder: "optional" })}</label>}
        <div className="wide pd-go"><button className="act go" disabled={busy}>{busy && <i className="spin-b" />}{draft.id ? "Save" : `Add ${v.name?.trim() || "it"}`}</button>{err && <p className="pd-err" role="alert">{err}</p>}</div>
      </form>
    </Box>
  );
}

interface Repo { name: string; full: string; pushed: string; language: string | null }

/** Bring in what is already on GitHub, several at once. */
export function Import({ have, close, done }: { have: Set<string>; close: () => void; done: (n: number) => void }) {
  const [d, setD] = useState<{ connected: boolean; repos: Repo[] } | null>(null), [err, setErr] = useState(""), [on, setOn] = useState<Set<string>>(new Set()), [busy, setBusy] = useState(false);
  useEffect(() => { ask<{ connected: boolean; repos: Repo[] }>("/api/products?view=repos").then(setD, (e: Error) => setErr(e.message)); }, []);
  const list = d?.repos.filter((r) => !have.has(r.full.toLowerCase())) ?? [];
  const go = async () => {
    setBusy(true); setErr("");
    try { const r = await ask<{ ids: string[] }>("/api/products", { action: "many", repos: [...on] }); sound.chime(); done(r.ids.length); } catch (e) { setErr((e as Error).message); sound.error(); } finally { setBusy(false); }
  };
  return (
    <Box className="pd-form">
      <header><h2>From GitHub</h2><button className="act icon" type="button" onClick={close} aria-label="Close"><X aria-hidden /></button></header>
      {err ? <p className="pd-err" role="alert">{err}</p> : !d ? <p className="waiting"><Lines label="Reading your repositories" /></p>
        : !d.connected ? <p className="pd-note">SAGE has no GitHub token, so it can&apos;t list them. Put one in the environment as GITHUB_TOKEN, or add the product by hand and type its repository.</p>
          : !list.length ? <p className="pd-note">Everything on GitHub is already here.</p> : (
            <>
              <ul className="pd-repos">{list.map((r) => <li key={r.full}><label><input type="checkbox" checked={on.has(r.full)} onChange={() => setOn((s) => { const n = new Set(s); if (n.has(r.full)) n.delete(r.full); else n.add(r.full); return n; })} /><b>{r.name}</b><span>{[r.language, `pushed ${agoSaid(r.pushed)}`].filter(Boolean).join(", ")}</span></label></li>)}</ul>
              <div className="pd-go"><button className="act go" disabled={!on.size || busy} onClick={() => void go()}>{busy && <i className="spin-b" />}Bring in {on.size || ""}</button></div>
            </>
          )}
    </Box>
  );
}
