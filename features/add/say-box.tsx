"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, Camera, Mic, X } from "lucide-react";
import { formAt, type Filled } from "@/core/fill";
import { useVoice } from "@/features/voice/use-voice";
import { sound } from "@/lib/sound";
import "./add.css";

/** Ask what a sentence or a photo says, as forms. */
export async function askFill(b: { text: string; image?: string; form?: string }): Promise<{ items: Filled[]; by: "ai" | "rules" } | string> {
  const j = await fetch("/api/fill", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => null);
  return j?.ok ? j.data : j?.error ?? "That didn't get through. Try once more.";
}

/**
 * Say it, type it or photograph it, and the form underneath fills in.
 *
 * It goes above a form and never in place of one. What it reads is put into
 * the same boxes, to be looked at and changed before anything is saved.
 */
export function SayBox({ form, onFill, place, autoFocus }: { form?: string; onFill: (items: Filled[], by: "ai" | "rules") => void; place?: string; autoFocus?: boolean }) {
  const [text, setText] = useState(""), [pic, setPic] = useState<{ url: string; name: string } | null>(null), [state, setState] = useState<"" | "busy">(""), [said, setSaid] = useState("");
  const file = useRef<HTMLInputElement>(null), box = useRef<HTMLTextAreaElement>(null), held = useRef(text); held.current = text;
  const voice = useVoice({ onTranscript: (t) => setText((was) => (was.trim() ? `${was.trim()} ${t}` : t)) });
  useEffect(() => { if (autoFocus && !matchMedia("(pointer: coarse)").matches) box.current?.focus(); }, [autoFocus]);

  const go = async (image = pic) => {
    const t = held.current.trim();
    if ((!t && !image) || state) return;
    if (voice.listening) voice.stop();
    setState("busy"); setSaid(""); sound.tick();
    const r = await askFill({ text: t, form, ...(image ? { image: image.url } : {}) });
    setState("");
    if (typeof r === "string") { setSaid(r); return; }
    if (!r.items.length) { setSaid("Nothing in that fits here. Try it with the amount, the name or the day."); return; }
    setText(""); setPic(null); onFill(r.items, r.by); sound.chime();
    const left = form ? r.items[0].missing.map((k) => formAt(form)?.fields.find((f) => f.key === k)?.label.toLowerCase()).filter(Boolean) : [];
    setSaid(form ? (left.length ? `Filled in. Still needs ${left.join(" and ")}.` : "Filled in. Check it, then save.") : "");
  };
  const take = async (f?: File) => {
    if (!f) return;
    try { const { shrink } = await import("@/features/ask/shrink"); const p = await shrink(f), next = { url: p.url, name: p.filename ?? "photo" }; setPic(next); if (!held.current.trim()) void go(next); } catch (e) { setSaid((e as Error).message); }
  };

  return (
    <div className="ad-say" data-nowrite>
      <div className="ad-say-in">
        <button type="button" className="ad-i" onClick={() => file.current?.click()} aria-label="Read a photo or a PDF" title="Read a photo or a PDF"><Camera aria-hidden /></button>
        <input ref={file} type="file" hidden accept="image/*,application/pdf" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; void take(f); }} />
        <textarea ref={box} rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={voice.listening ? "Listening" : place ?? "Say it in a sentence and the form fills in"} aria-label={place ?? "Say it in a sentence and the form fills in"}
          onPaste={(e) => { const f = e.clipboardData.files[0]; if (f) { e.preventDefault(); void take(f); } }}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void go(); } }} />
        {pic && <span className="ad-pic">{pic.name}<button type="button" onClick={() => setPic(null)} aria-label={`Drop ${pic.name}`}><X aria-hidden /></button></span>}
        {voice.supported && <button type="button" className={`ad-i${voice.listening ? " rec" : ""}`} onClick={() => (voice.listening ? voice.stop() : voice.start())} aria-label={voice.listening ? "Stop listening" : "Speak"} aria-pressed={voice.listening}><Mic aria-hidden /></button>}
        <button type="button" className="ad-i go" onClick={() => void go()} disabled={state === "busy" || (!text.trim() && !pic)} aria-label="Fill it in">{state ? <i className="spin-b" /> : <ArrowUp aria-hidden />}</button>
      </div>
      <p role="status">{state ? "Reading" : said}</p>
    </div>
  );
}
