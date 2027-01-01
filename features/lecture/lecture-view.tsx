"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { FileAudio, Mic, Pause, Play, Sparkles, Square, X } from "lucide-react";
import { Scenery } from "@/components/kit";
import { clock, spoken } from "@/core/lecture";
import { notifyDataChanged } from "@/lib/live";
import { change, clear, hearFile, load, open, pause, record, stop, useLecture, type Size } from "./recorder";
import "@/components/page.css";
import "@/components/kit.css";
import "./lecture.css";

const LANGS = [["en", "English"], ["hi", "Hindi"], ["", "Work it out"]] as const;
const SIZES: [Size, string, string][] = [["base", "Quick", "Keeps up on most laptops. 80 to 210 MB, once."], ["small", "Careful", "Better with accents and names, and slower. 250 to 590 MB, once."]];

export function LectureView() {
  const s = useLecture(), pick = useRef<HTMLInputElement>(null), end = useRef<HTMLDivElement>(null);
  const [making, setMaking] = useState<"" | "notes" | "words">(""), [bad, setBad] = useState(""), [made, setMade] = useState<{ id: string; title: string; cards: number } | null>(null), [sure, setSure] = useState(false), [over, setOver] = useState(false);
  useEffect(() => { open(); }, []);
  useEffect(() => { const el = end.current?.parentElement; if (el && el.scrollHeight - el.scrollTop - el.clientHeight < 200) el.scrollTop = el.scrollHeight; }, [s.lines.length]);
  const going = s.phase !== "idle", working = s.behind > 0 && !going, share = s.got[1] ? Math.round((s.got[0] / s.got[1]) * 100) : 0;

  const make = async (plain: boolean) => {
    setMaking(plain ? "words" : "notes"); setBad("");
    const j = await fetch("/api/lecture", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: s.title, lines: s.lines, plain }) }).then((r) => r.json()).catch(() => null);
    setMaking("");
    if (!j?.ok) { setBad(j?.error ?? "Nothing answered. Your words are safe here. Try it once more."); return; }
    setMade(j.data); clear(); notifyDataChanged("notes"); notifyDataChanged("review");
  };
  const begin = (go: () => void) => { setMade(null); setBad(""); setSure(false); go(); };
  const state = s.phase === "on" ? "Listening" : s.phase === "paused" ? "Paused" : working ? "Writing down the rest" : s.lines.length ? "Ready to make notes" : "";

  return (
    <div className="k-page lc" data-over={over || undefined} onDragOver={(e) => { if (!going && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !going) begin(() => void hearFile(f)); }}>
      <Scenery plate="console"><div>
        <h1 className="k-h1">{going || s.lines.length ? <span className="lc-time" role="timer">{clock(s.seconds)}</span> : "Lectures"}</h1>
        <p className="k-sub" role="status">{state || "Record one and get the words, the notes and the study cards."}</p>
      </div></Scenery>
      <input ref={pick} type="file" hidden accept="audio/*,video/mp4,video/webm,.m4a,.mp3,.wav,.ogg" onChange={(e) => { const f = e.target.files?.[0]; if (f) begin(() => void hearFile(f)); e.target.value = ""; }} />

      <section className="k-card lc-deck" aria-label="Recording">
        <div className="lc-row">
          {going ? <>
            <button className="act go lc-big" onClick={stop}><Square aria-hidden /> Stop</button>
            <button className="act" onClick={pause}>{s.phase === "on" ? <Pause aria-hidden /> : <Play aria-hidden />} {s.phase === "on" ? "Pause" : "Go on"}</button>
            <span className="lc-level" aria-hidden><i style={{ transform: `scaleX(${Math.min(1, s.level * 1.6)})` }} /></span>
          </> : <>
            <button className={`act lc-big${s.lines.length ? "" : " go"}`} onClick={() => begin(() => void record())} disabled={working || !!making}><Mic aria-hidden /> {s.lines.length ? "Record more" : "Record"}</button>
            <button className="act" onClick={() => pick.current?.click()} disabled={working || !!making}><FileAudio aria-hidden /> Open a recording</button>
          </>}
          <input className="fld" value={s.title} onChange={(e) => change({ title: e.target.value })} placeholder="What is it called?" aria-label="Name of the lecture" maxLength={120} />
        </div>
        {s.model === "loading" && <div className="lc-get" role="status"><span>{share < 100 && s.got[1] ? `Fetching the listening model, ${share}%. ${going ? "Keep going, it is all being recorded." : "This happens once."}` : "Getting the listening model ready"}</span><progress max={100} value={share} aria-label="Fetched" /></div>}
        {s.model === "ready" && s.behind > 40 && <p className="k-note">{Math.round(s.behind / 60) || 1} min still to write down{s.on === "wasm" ? ". It will catch up after you stop" : ""}.</p>}
        {(s.bad || bad) && <p className="k-err" role="alert">{bad || s.bad} {s.model === "failed" && <button className="act" onClick={() => void load()}>Try again</button>}</p>}
        {s.lost > 0 && <p className="k-note">{s.lost} short part{s.lost === 1 ? "" : "s"} could not be written down.</p>}
        <div className="lc-set">
          <div><span id="lc-l">Spoken in</span><div className="pick" role="group" aria-labelledby="lc-l">{LANGS.map(([v, l]) => <button key={v} aria-pressed={s.lang === v} onClick={() => change({ lang: v })}>{l}</button>)}</div></div>
          <div><span id="lc-s">Listening</span><div className="pick" role="group" aria-labelledby="lc-s">{SIZES.map(([v, l]) => <button key={v} aria-pressed={s.size === v} onClick={() => change({ size: v })}>{l}</button>)}</div><p className="k-note">{SIZES.find((x) => x[0] === s.size)![2]}</p></div>
        </div>
      </section>

      {made && <section className="k-card lc-made" role="status"><h2>{made.title}</h2><p className="k-note">{made.cards > 0 ? `The note is in Lectures, and ${made.cards} study card${made.cards === 1 ? " is" : "s are"} ready.` : made.cards < 0 ? "The note is in Lectures. Its study cards were not saved." : "The note is in Lectures."}</p><div className="lc-row"><Link className="act go" href={`/board?n=${made.id}`}>Read the note</Link>{made.cards > 0 && <Link className="act" href="/review">Study the cards</Link>}</div></section>}

      {(s.lines.length > 0 || going) ? <section className="k-card lc-words" aria-label="What was said">
        <div className="lc-text" tabIndex={0} role="log" aria-label="What was said">
          {s.lines.map((l, i) => <p key={`${l.at}-${i}`}><time>{clock(l.at)}</time><span>{l.text}</span></p>)}
          {!s.lines.length && <p className="k-note">The words come in about every half a minute.</p>}
          <div ref={end} />
        </div>
        {!going && <footer className="lc-row">
          <button className="act go" disabled={working || !!making} onClick={() => void make(false)}>{making === "notes" ? <i className="spin-b" aria-hidden /> : <Sparkles aria-hidden />} {making === "notes" ? "Making notes, about half a minute" : "Make notes and cards"}</button>
          <button className="act" disabled={working || !!making} onClick={() => void make(true)}>{making === "words" ? "Keeping them" : "Keep just the words"}</button>
          <button className="act" onClick={() => void navigator.clipboard.writeText(spoken(s.lines)).catch(() => undefined)}>Copy</button>
          <button className="act lc-off" disabled={!!making} onClick={() => { if (sure) { clear(); setSure(false); } else setSure(true); }} onBlur={() => setSure(false)}><X aria-hidden /> {sure ? "Throw the words away?" : "Start over"}</button>
        </footer>}
      </section> : !made && <section className="k-card lc-none"><h2>The sound stays on this device</h2><p className="k-note">Your own computer listens and writes the words down. If you ask for notes, those words go to Gemini, and the sound never does. Ask before you record someone.</p></section>}
    </div>
  );
}
