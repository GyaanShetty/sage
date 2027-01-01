"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Camera, Flashlight, ImageUp, Plus, Trash2, X } from "lucide-react";
import { amounts, codeOf, odd, portion, type Pack } from "@/core/fitness/pack";
import type { Read, Sums } from "@/core/fitness/food";
import { shrink } from "@/features/ask/shrink";
import { whyNot } from "@/features/gestures/hands";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { CodeCamera, reader } from "./codes";
import { Num } from "./items";
import "./form.css";

const api = (method: string, body?: object, q = "") => fetch(`/api/fitness/pack${q}`, { method, ...(body ? { headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; error?: string; data?: Record<string, unknown> } | null>;
const n0 = (n: number) => Math.round(n).toLocaleString("en-IN"), PARTS: [keyof Sums, string][] = [["kcal", "Calories"], ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"], ["fibre", "Fibre"]];
type Draft = { name: string; unit: "g" | "ml"; per: Record<keyof Sums, number | null>; serving: number | null };
const draftOf = (p: Pack | null): Draft => ({ name: p?.name ?? "", unit: p?.unit ?? "g", per: p?.per ? { ...p.per } : { kcal: null, protein: null, carbs: null, fat: null, fibre: null }, serving: p?.serving ?? null });

/** Point it at a packet, say how much you had. */
export function Packet({ put, close }: { put: (got: Read[]) => void; close: () => void }) {
  const box = useRef<HTMLDialogElement>(null), video = useRef<HTMLVideoElement>(null), cam = useRef<CodeCamera | null>(null), photo = useRef<HTMLInputElement>(null), table = useRef<HTMLInputElement>(null), name = useRef<HTMLHeadingElement>(null);
  const had = useFeed<{ packs: Pack[] }>("/api/fitness/pack", { everyMs: 30 * 60_000, scopes: ["health"] }), mine = useRef<Pack[]>([]); mine.current = had.data?.packs ?? [];
  const [eye, setEye] = useState<"off" | "starting" | "on">("starting"), [lit, setLit] = useState<boolean | null>(null), [typed, setTyped] = useState(""), [busy, setBusy] = useState(""), [wrong, setWrong] = useState("");
  const [code, setCode] = useState(""), [pack, setPack] = useState<Pack | null>(null), [fix, setFix] = useState<Draft | null>(null), [much, setMuch] = useState<number | null>(null), [known, setKnown] = useState(true);

  const show = useCallback((p: Pack | null, c: string) => { setCode(c); setPack(p); setKnown(!!p); setFix(p?.per ? null : draftOf(p)); setMuch(p ? amounts(p)[0]?.n ?? 100 : 100); setTimeout(() => name.current?.focus(), 0); }, []);
  const look = useCallback(async (c: string) => {
    cam.current?.stop(); cam.current = null; setEye("off"); setWrong(""); sound.success();
    const own = mine.current.find((p) => p.code === c); if (own?.per) return show(own, c);
    setBusy("Looking it up"); const r = await api("GET", undefined, `?code=${c}`); setBusy("");
    // Nothing known about it can still be filled in, and so can one that couldn't be looked up.
    if (r?.ok) show((r.data?.pack as Pack | null) ?? null, c); else { show(null, c); setWrong(r?.error ?? "That needs a connection. You can fill it in from the packet."); }
  }, [show]);
  const scan = useCallback(async () => {
    cam.current?.stop(); setCode(""); setPack(null); setFix(null); setWrong(""); setLit(null); setEye("starting"); if (!video.current) return;
    const c = new CodeCamera(video.current, (x) => void look(x)); cam.current = c;
    try { await c.start(); if (cam.current === c) { setEye("on"); setLit(c.lit ? false : null); } } catch (e) { if (cam.current === c) { c.stop(); cam.current = null; setEye("off"); setWrong(`${whyNot(e, "The scanner")} You can type the number instead.`); } }
  }, [look]);
  useEffect(() => { const d = box.current; if (d && !d.open) d.showModal(); void scan(); return () => { cam.current?.stop(); cam.current = null; }; }, [scan]);

  const fromPhoto = async (f?: File) => {
    if (!f) return; setBusy("Reading the barcode"); setWrong("");
    try { const b = await createImageBitmap(f), c = await (await reader())(b); b.close(); setBusy(""); if (c) await look(c); else setWrong("No barcode found in that photo. Get closer, with the lines flat and sharp."); } catch { setBusy(""); setWrong("That photo couldn't be read."); }
  };
  const fromLabel = async (f?: File) => {
    if (!f || !fix) return; setBusy("Reading the label"); setWrong("");
    try { const p = await shrink(f), r = await api("POST", { image: p.url }); setBusy(""); if (!r?.ok) return setWrong(r?.error ?? "That needs a connection."); const g = r.data as unknown as { name: string; per: Sums; unit: "g" | "ml"; serving: number | null }; setFix({ name: fix.name || g.name, per: g.per, unit: g.unit, serving: g.serving ?? fix.serving }); } catch (e) { setBusy(""); setWrong((e as Error).message); }
  };
  const save = (e: FormEvent) => {
    e.preventDefault(); if (!fix) return; if (!fix.name.trim()) return setWrong("Give it a name."); if (fix.per.kcal === null) return setWrong("It needs its calories, for 100 g or 100 ml.");
    const per = Object.fromEntries(PARTS.map(([k]) => [k, fix.per[k] ?? 0])) as unknown as Sums, p: Pack = { code, name: fix.name.trim(), brand: pack && fix.name.trim() === pack.name ? pack.brand : "", per, unit: fix.unit, serving: fix.serving, whole: pack?.whole ?? null, from: "you" };
    setWrong(""); setPack(p); setFix(null); setKnown(true); setMuch(amounts(p)[0]?.n ?? 100);
    void api("PUT", { pack: p }).then((r) => { if (!r?.ok) setWrong("Those figures weren't saved for next time. You can still add it."); else notifyDataChanged("health"); });
  };
  const add = () => { const got = pack && much ? portion(pack, much) : null; if (!got || !pack) return; put([got]); void api("PUT", { pack: { ...pack, last: much! } }); close(); };
  const forget = async () => { const r = await api("DELETE", undefined, `?code=${code}`); if (r?.ok) { notifyDataChanged("health"); void scan(); } else setWrong("That wasn't forgotten. Try again."); };
  const got = pack && much ? portion(pack, much) : null, start = !code && !busy, saved = mine.current.some((p) => p.code === code);

  return (
    <dialog ref={box} className="pk" aria-label="Scan a packet" onClose={close} onClick={(e) => { if (e.target === box.current) close(); }}>
      <div>
        <header><h2 ref={name} tabIndex={-1} style={{ outline: "none" }}>{busy || (code ? (fix ? (known ? "Check the figures" : "New to the database") : pack?.name) : "Scan a packet")}</h2><button type="button" className="act icon" onClick={close} aria-label="Close"><X aria-hidden /></button></header>
        <div className="pk-cam" hidden={!start} style={start ? undefined : { display: "none" }}>
          <video ref={video} muted playsInline aria-label="The camera" />{eye === "on" ? <i aria-hidden /> : <p>{eye === "starting" ? "Starting the camera" : "The camera is off."}</p>}
          {lit !== null && <button type="button" className="act icon" aria-pressed={lit} aria-label="Light" onClick={() => { cam.current?.light(!lit); setLit(!lit); }}><Flashlight aria-hidden /></button>}
        </div>
        {wrong && <p className="k-err" role="alert">{wrong}</p>}
        {start && <>
          <form className="pk-type" onSubmit={(e) => { e.preventDefault(); const c = codeOf(typed); if (c) void look(c); else setWrong("That number doesn't check out. It's the 8, 12 or 13 digits under the lines."); }}>
            <input className="fld" inputMode="numeric" value={typed} maxLength={18} onChange={(e) => setTyped(e.target.value.replace(/[^\d\s-]/g, ""))} placeholder="Or type the number" aria-label="The number under the barcode" autoComplete="off" /><button className="act" disabled={!typed.trim()}>Find</button>
            <button type="button" className="act icon" onClick={() => photo.current?.click()} aria-label="From a photo" title="From a photo"><ImageUp aria-hidden /></button><input ref={photo} type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void fromPhoto(f); }} />
          </form>
          {eye === "off" && <div className="pk-acts"><button type="button" className="act" onClick={() => void scan()}><Camera aria-hidden /> Try the camera again</button></div>}
          {mine.current.length > 0 && <div className="pk-had"><h3>Had before</h3><ul>{mine.current.slice(0, 8).map((p) => <li key={p.code}><button type="button" onClick={() => { cam.current?.stop(); cam.current = null; setEye("off"); show(p, p.code); }}><b>{p.name}</b><span>{p.last ? `${p.last} ${p.unit}` : p.brand}</span></button></li>)}</ul></div>}
        </>}
        {code && !fix && pack?.per && <>
          {(pack.brand || pack.made) && <p>{[pack.brand, pack.made ? "These figures are for it cooked as the packet says." : ""].filter(Boolean).join(". ")}</p>}
          <div className="pk-much" role="group" aria-label="How much"><label><Num v={much} set={setMuch} label={`How much, in ${pack.unit === "ml" ? "millilitres" : "grams"}`} max={3000} /> {pack.unit}</label>{amounts(pack).map((a) => <button key={a.label} type="button" className="act" aria-pressed={much === a.n} onClick={() => setMuch(a.n)}>{a.label}</button>)}</div>
          <dl className="pk-sum">{PARTS.map(([k, say]) => <div key={k}><dt>{say}</dt><dd>{pack.blank?.includes(k) ? "?" : got ? `${k === "kcal" ? n0(got.kcal) : got[k]}${k === "kcal" ? "" : " g"}` : "–"}</dd></div>)}</dl>
          {odd(pack.per) ? <p>These don&apos;t add up, so check them against the packet.</p> : pack.blank?.length ? <p>A question mark is something nobody has filled in. It counts as nothing.</p> : null}
          <div className="pk-acts"><button type="button" className="act go" disabled={!got} onClick={add}><Plus aria-hidden /> Add to today</button><button type="button" className="act" onClick={() => { setWrong(""); setFix(draftOf(pack)); }}>Fix the figures</button><button type="button" className="act" onClick={() => void scan()}>Scan another</button>{saved && <button type="button" className="act icon" onClick={() => void forget()} aria-label="Forget this packet" title="Forget this packet"><Trash2 aria-hidden /></button>}</div>
          <p className="k-note">{pack.from === "you" ? "Your own figures for this packet." : <>From <a href={`https://world.openfoodfacts.org/product/${pack.code}`} target="_blank" rel="noreferrer">Open Food Facts</a>, filled in by volunteers.</>}</p>
        </>}
        {code && fix && !busy && <form className="pk-fix" onSubmit={save}>
          <p className="all">{pack ? (pack.per ? "Copy them from the packet. Yours are used from now on." : `${pack.name} is known, but nobody has filled in its figures. Copy them from the packet once and it's remembered.`) : "Copy the figures from the back once and it's remembered."}</p>
          <div className="all pk-acts"><button type="button" className="act" onClick={() => table.current?.click()}><Camera aria-hidden /> Read them from a photo</button><input ref={table} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void fromLabel(f); }} /></div>
          <label className="all"><span>Name</span><input className="fld" value={fix.name} maxLength={60} onChange={(e) => setFix({ ...fix, name: e.target.value })} /></label>
          <label><span>Figures are for</span><select className="fld" value={fix.unit} onChange={(e) => setFix({ ...fix, unit: e.target.value as "g" | "ml" })}><option value="g">100 g</option><option value="ml">100 ml</option></select></label>
          {PARTS.map(([k, say]) => <label key={k}><span>{say}{k === "kcal" ? "" : ", g"}</span><Num v={fix.per[k]} set={(v) => setFix({ ...fix, per: { ...fix.per, [k]: v } })} label={`${say} for 100 ${fix.unit}`} max={k === "kcal" ? 950 : 100} /></label>)}
          <label><span>One serving, {fix.unit}</span><Num v={fix.serving} set={(serving) => setFix({ ...fix, serving })} label="One serving" max={3000} /></label>
          <div className="all pk-acts"><button className="act go">Save and go on</button><button type="button" className="act" onClick={() => (pack?.per ? setFix(null) : void scan())}>{pack?.per ? "Cancel" : "Scan another"}</button></div>
        </form>}
      </div>
    </dialog>
  );
}
