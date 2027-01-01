"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { ArrowLeft, ArrowRight, Camera, Download, FileText, ImagePlus, NotebookPen, Receipt, RotateCw, ScanText, Sparkles, Trash2, WalletCards } from "lucide-react";
import { Scenery } from "@/components/kit";
import { nameOf, placeOf } from "@/core/reader";
import { receipt, sound, type Look, type Point, type Quad } from "@/core/scan";
import { asPdf } from "@/core/scan/pdf";
import { addFile } from "@/features/reader/file";
import { notifyDataChanged } from "@/lib/live";
import { toast } from "@/lib/toast";
import { add, change, clear, drop, leaves, move, press, read, useScan, type Sheet } from "./engine";
import "@/components/page.css";
import "@/components/kit.css";
import "./scan.css";

const LOOKS: [Look, string][] = [["clean", "Clean"], ["ink", "Black and white"], ["colour", "As it is"]], LANGS = [["eng", "English"], ["hin", "Hindi"], ["eng+hin", "Both"]] as const, CORNER = ["Top left", "Top right", "Bottom right", "Bottom left"];
const post = (u: string, b: unknown) => fetch(u, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => null) as Promise<{ ok: boolean; data?: { id?: string; cards?: number; text?: string }; error?: string; waiting?: boolean } | null>;

export function ScanView() {
  const { sheets, on, lang, got } = useScan(), cam = useRef<HTMLInputElement>(null), pick = useRef<HTMLInputElement>(null);
  const [bad, setBad] = useState(""), [busy, setBusy] = useState(""), [title, setTitle] = useState(""), [done, setDone] = useState<{ said: string; href: string; to: string } | null>(null), [over, setOver] = useState(false), [pay, setPay] = useState<{ amount: string; who: string } | null>(null), [sure, setSure] = useState(false);
  const me = sheets.find((s) => s.id === on) ?? sheets[0], text = sheets.map((s) => s.text).filter(Boolean).join("\n\n"), moving = sheets.some((s) => s.state === "finding" || s.state === "reading");
  const name = title.trim() || (text.split("\n").find((l) => l.replace(/[^\p{L}]/gu, "").length > 4)?.slice(0, 70) ?? `Scan ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`);
  const take = async (f: Iterable<File>) => { setBad(""); setDone(null); const list = [...f].filter((x) => x.type.startsWith("image/") || /\.(jpe?g|png|webp|heic)$/i.test(x.name)); if (!list.length) return setBad("Pictures only. A PDF goes in the Reader."); setBad(await add(list)); };
  useEffect(() => { const f = (e: ClipboardEvent) => { const pics = [...(e.clipboardData?.files ?? [])].filter((x) => x.type.startsWith("image/")); if (pics.length) { e.preventDefault(); void take(pics); } }; window.addEventListener("paste", f); return () => window.removeEventListener("paste", f); }, []);
  const all = async () => { for (const s of useScan.getState().sheets) if (!s.text) await read(s.id); };
  const run = async (what: string, work: () => Promise<string | void>) => { setBusy(what); setBad(""); setDone(null); try { const r = await work(); if (r) setBad(r); } catch (e) { setBad((e as Error).message); } setBusy(""); };

  const file = async () => new Blob([asPdf(await leaves(sheets), name) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  const note = () => run("note", async () => { const r = await post("/api/brain", { op: "add", title: name, md: text, folder: "Scans" }); if (!r?.ok) return r?.error ?? "It was not saved."; notifyDataChanged("notes"); setDone({ said: r.waiting ? "Saved on this device. It goes to your notes when there is a connection." : "It is in your notes, in Scans.", href: `/board?n=${r.data!.id}`, to: "Open the note" }); });
  const cards = () => run("cards", async () => { const r = await post("/api/scan", { op: "cards", text, title: name }); if (!r?.ok) return r?.error ?? "No cards were made."; notifyDataChanged("review"); setDone({ said: `${r.data!.cards} study card${r.data!.cards === 1 ? " is" : "s are"} ready.`, href: "/review", to: "Review them" }); });
  const book = () => run("book", async () => { const b = await addFile(await file(), name, () => undefined); notifyDataChanged("books"); setDone({ said: "It is in the Reader.", href: placeOf(b.id), to: "Open it" }); });
  const save = () => run("file", async () => { const u = URL.createObjectURL(await file()), a = document.createElement("a"); a.href = u; a.download = `${nameOf(name).replace(/[\\/:*?"<>|]+/g, " ").trim() || "Scan"}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 30_000); });
  const spend = () => run("pay", async () => { const amount = Number(pay!.amount); if (!(amount > 0)) return "How much was it?"; const r = await post("/api/expenses", { amount, merchant: pay!.who || "Receipt" }); if (!r?.ok) return r?.error ?? "It was not saved."; notifyDataChanged("money"); setPay(null); setDone({ said: `₹${amount.toLocaleString("en-IN")} is in your spending.`, href: "/budget", to: "Open Budget" }); });
  const help = (s: Sheet) => run("help", async () => {
    const pic = await createImageBitmap(s.out!), by = Math.min(1, 1800 / Math.max(pic.width, pic.height)), c = document.createElement("canvas"); c.width = Math.round(pic.width * by); c.height = Math.round(pic.height * by); c.getContext("2d")!.drawImage(pic, 0, 0, c.width, c.height); pic.close();
    const r = await post("/api/scan", { op: "read", image: c.toDataURL("image/jpeg", 0.82) }); if (!r?.ok) return r?.error ?? "Nothing answered."; change(s.id, { text: r.data!.text!, state: "read", sure: null, said: "" });
  });

  return (
    <div className="k-page sc" data-over={over || undefined} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) void take([...e.dataTransfer.files]); }}>
      {!sheets.length && <Scenery plate="gauges"><div><h1 className="k-h1">Scanner</h1><p className="k-sub">Photograph a handout, a whiteboard or a receipt. It is straightened and read on this device.</p></div></Scenery>}
      {sheets.length > 0 && <h1 className="sr-only">Scanner</h1>}
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files?.length) void take([...e.target.files]); e.target.value = ""; }} />
      <input ref={pick} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) void take([...e.target.files]); e.target.value = ""; }} />

      <section className="k-card sc-top">
        <button className={`act${sheets.length ? "" : " go"}`} onClick={() => cam.current?.click()}><Camera aria-hidden /> {sheets.length ? "Another page" : "Take a photo"}</button>
        <button className="act" onClick={() => pick.current?.click()}><ImagePlus aria-hidden /> {sheets.length ? "Add pictures" : "Open pictures"}</button>
        {sheets.length > 0 ? <button className="act sc-off" onClick={() => { if (sure) { clear(); setTitle(""); setDone(null); setPay(null); setSure(false); } else setSure(true); }} onBlur={() => setSure(false)}><Trash2 aria-hidden /> {sure ? "Throw the pages away?" : "Start over"}</button> : <p className="k-note">You can also drop or paste a picture here. The first scan fetches the page finder, about 10 MB, once.</p>}
        {sheets.length > 0 && <ol className="sc-strip" aria-label="Pages">{sheets.map((s, i) => <li key={s.id}><button aria-pressed={s.id === me?.id} onClick={() => useScan.setState({ on: s.id })} aria-label={`Page ${i + 1}${s.text ? ", read" : ""}`}>
          {/* eslint-disable-next-line @next/next/no-img-element -- made here a moment ago */}
          {s.url ? <img src={s.url} alt="" /> : <i className="spin-b" aria-hidden />}<span>{i + 1}</span></button></li>)}</ol>}
      </section>
      {bad && <p className="k-err" role="alert">{bad}</p>}

      {me && <section className="k-card sc-work" aria-label="This page">
        <Corners key={me.id} s={me} />
        <div className="sc-out">
          <div className="sc-tools">
            <div className="pick" role="group" aria-label="Look">{LOOKS.map(([k, l]) => <button key={k} aria-pressed={me.look === k} onClick={() => { change(me.id, { look: k }); void press(me.id); }}>{l}</button>)}</div>
            <button className="act icon" aria-label="Turn" title="Turn" onClick={() => { change(me.id, { turn: (me.turn + 1) % 4 }); void press(me.id); }}><RotateCw aria-hidden /></button>
            {sheets.length > 1 && <><button className="act icon" aria-label="Move earlier" title="Move earlier" disabled={sheets[0].id === me.id} onClick={() => move(me.id, -1)}><ArrowLeft aria-hidden /></button><button className="act icon" aria-label="Move later" title="Move later" disabled={sheets.at(-1)!.id === me.id} onClick={() => move(me.id, 1)}><ArrowRight aria-hidden /></button></>}
            <button className="act icon" aria-label="Remove this page" title="Remove this page" onClick={() => drop(me.id)}><Trash2 aria-hidden /></button>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- made here a moment ago */}
          <div className="sc-flat">{me.url ? <img src={me.url} alt="The page, straightened" /> : <p className="k-note" role="status">{me.state === "failed" ? me.said : "Finding the page"}</p>}</div>
        </div>
      </section>}

      {me && <section className="k-card sc-words">
        <div className="k-h"><h2>Words</h2><div className="pick" role="group" aria-label="Written in">{LANGS.map(([k, l]) => <button key={k} aria-pressed={lang === k} onClick={() => useScan.setState({ lang: k })}>{l}</button>)}</div></div>
        <div className="sc-row">
          <button className={`act${text ? "" : " go"}`} disabled={!me.out || moving || !!busy} onClick={() => void (sheets.length > 1 && !text ? all() : read(me.id))}><ScanText aria-hidden /> {me.state === "reading" || (moving && got !== null) ? `Reading${got ? `, ${Math.round(got * 100)}%` : ""}` : me.text ? "Read this page again" : sheets.length > 1 && !text ? "Read every page" : "Read the words"}</button>
          <button className="act" disabled={!me.out || moving || !!busy} onClick={() => void help(me)}><Sparkles aria-hidden /> {busy === "help" ? "Gemini is reading it" : "Read with Gemini"}</button>
          <p className="k-note">{me.sure !== null && me.sure < 65 ? "That was hard to read. It may be handwriting, which Gemini reads better." : "Printed words are read here, and the picture stays on this device. Gemini is for handwriting, and gets this one page when you press it."}</p>
        </div>
        {(me.text || me.state === "read") && <textarea className="fld" value={me.text} onChange={(e) => change(me.id, { text: e.target.value })} aria-label="Words on this page" rows={Math.min(18, Math.max(6, me.text.split("\n").length + 2))} placeholder="Nothing was found on this page. You can type it here." />}
        {me.said && <p className="k-note" role="status">{me.said}</p>}
      </section>}

      {me && <section className="k-card sc-save">
        <label><span>Name</span><input className="fld" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={name} maxLength={120} /></label>
        <div className="sc-row">
          <button className={`act${text ? " go" : ""}`} disabled={!text || !!busy || moving} onClick={() => void note()}><NotebookPen aria-hidden /> {busy === "note" ? "Saving" : "Save as a note"}</button>
          <button className="act" disabled={text.length < 20 || !!busy || moving} onClick={() => void cards()}><WalletCards aria-hidden /> {busy === "cards" ? "Making them" : "Make study cards"}</button>
          <button className="act" disabled={!sheets.some((s) => s.out) || !!busy || moving} onClick={() => void book()}><FileText aria-hidden /> {busy === "book" ? "Sending it" : "Put in the Reader"}</button>
          <button className="act" disabled={!sheets.some((s) => s.out) || !!busy || moving} onClick={() => void save()}><Download aria-hidden /> Download PDF</button>
          <button className="act" disabled={!text || !!busy || moving} onClick={() => { const r = receipt(text); setPay({ amount: r.amount ? String(r.amount) : "", who: r.who }); }}><Receipt aria-hidden /> It&apos;s a receipt</button>
        </div>
        {!text && <p className="k-note">A PDF can be saved now. Read the words first and they can be searched and highlighted in it too.</p>}
        {pay && <form className="sc-row sc-pay" onSubmit={(e) => { e.preventDefault(); void spend(); }}><label><span>Amount in ₹</span><input className="fld" inputMode="decimal" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value.replace(/[^\d.]/g, "") })} autoFocus /></label><label><span>Paid to</span><input className="fld" value={pay.who} onChange={(e) => setPay({ ...pay, who: e.target.value })} maxLength={60} /></label><button className="act go" disabled={!!busy}>Add to spending</button><button type="button" className="act" onClick={() => setPay(null)}>Cancel</button></form>}
        {done && <p role="status" className="sc-done">{done.said} <Link className="act" href={done.href}>{done.to}</Link></p>}
      </section>}
    </div>
  );
}

/** The photograph, with the page's corners to drag. Arrow keys move one too. */
function Corners({ s }: { s: Sheet }) {
  const canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), [q, setQ] = useState<Quad>(s.quad), held = useRef<number | null>(null), live = useRef(q), later = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => { const c = canvas.current!; const by = Math.min(1, 1100 / Math.max(s.from.width, s.from.height)); c.width = Math.round(s.from.width * by); c.height = Math.round(s.from.height * by); c.getContext("2d")!.drawImage(s.from, 0, 0, c.width, c.height); }, [s.from]);
  useEffect(() => { if (held.current === null) { setQ(s.quad); live.current = s.quad; } }, [s.quad]);
  useEffect(() => () => clearTimeout(later.current), []);
  const put = (i: number, p: Point) => { const n = live.current.map((x, j) => (j === i ? [Math.max(0, Math.min(1, p[0])), Math.max(0, Math.min(1, p[1]))] : x)) as Quad; if (!sound(n, 0.01)) return; live.current = n; setQ(n); };
  const keep = () => { change(s.id, { quad: live.current, said: "" }); void press(s.id); };
  const drag = (e: PointerEvent) => { if (held.current === null) return; const r = box.current!.getBoundingClientRect(); put(held.current, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); };
  const key = (i: number) => (e: KeyboardEvent) => { const by = e.shiftKey ? 0.03 : 0.005, d = ({ ArrowLeft: [-by, 0], ArrowRight: [by, 0], ArrowUp: [0, -by], ArrowDown: [0, by] } as Record<string, Point>)[e.key]; if (!d) return; e.preventDefault(); put(i, [live.current[i][0] + d[0], live.current[i][1] + d[1]]); clearTimeout(later.current); later.current = setTimeout(keep, 400); };
  return (
    <div className="sc-from"><div ref={box} className="sc-photo" style={{ aspectRatio: `${s.from.width} / ${s.from.height}`, maxWidth: `calc(62dvh * ${s.from.width / s.from.height})` }} onPointerMove={drag} onPointerUp={() => { if (held.current !== null) { held.current = null; keep(); } }} onPointerCancel={() => { held.current = null; }}>
      <canvas ref={canvas} aria-label="The photograph" role="img" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden><path fillRule="evenodd" d={`M0 0H100V100H0Z M${q.map((p) => `${p[0] * 100} ${p[1] * 100}`).join("L")}Z`} /><polygon points={q.map((p) => `${p[0] * 100},${p[1] * 100}`).join(" ")} /></svg>
      {q.map((p, i) => <button key={i} type="button" style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} aria-label={`${CORNER[i]} corner. Arrow keys move it.`} onKeyDown={key(i)} onPointerDown={(e) => { held.current = i; box.current!.setPointerCapture(e.pointerId); }} />)}
    </div></div>
  );
}
