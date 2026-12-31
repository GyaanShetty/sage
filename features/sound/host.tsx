"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Pause, Play, SkipForward, X } from "lucide-react";
import { useFocus } from "@/features/focus/use-focus";
import { desk } from "./engine";
import { dim, frame, recall, useSound } from "./use-sound";
import "./host.css";

const FADE = 40;

/** Keeps the time, follows the focus timer and holds the video, from whatever page is open. */
export function SoundHost() {
  const sleep = useSound((s) => s.sleep), now = useSound((s) => s.now), run = useFocus((s) => s.run), path = usePathname();
  useEffect(recall, []);
  useEffect(() => { const w = () => { if (!document.hidden) desk.wake(); }; document.addEventListener("visibilitychange", w); return () => document.removeEventListener("visibilitychange", w); }, []);

  useEffect(() => {
    if (!sleep) return;
    let sinking = false;
    const t = setInterval(() => {
      const left = (sleep.ends - Date.now()) / 1000;
      if (left <= 0) { clearInterval(t); useSound.getState().night(); return; }
      if (left <= FADE) { if (!sinking) { sinking = true; desk.sink(left); } dim(left / FADE); }
    }, 500);
    return () => clearInterval(t);
  }, [sleep]);

  // Only what starts while the page is open. A timer picked up after a reload has had no press, and stays silent.
  const before = useRef<number | null>(null), mine = useRef(false), woke = useRef(false);
  useEffect(() => {
    const s = useSound.getState(), ends = run?.ends ?? 0, was = before.current; before.current = ends;
    if (was === null || !woke.current) { const t = setTimeout(() => { woke.current = true; }, 400); return () => clearTimeout(t); }
    if (s.withFocus && !was && ends && !s.on) { mine.current = true; void s.play(); }
    else if (was && !ends && mine.current) { mine.current = false; s.stop(4); }
  }, [run?.ends]);

  const tube = now?.kind === "tube" ? now.tube : null;
  return (
    <>
      {path !== "/sound" && <SoundChip className="snd-pill" />}
      {tube && (
        <aside className="snd-tube" aria-label="Video">
          <header><b>{tube.name}</b><button onClick={() => useSound.getState().close()} aria-label="Close the video"><X aria-hidden /></button></header>
          <iframe key={tube.list ?? tube.id} ref={(el) => { frame.el = el; }} title={tube.name} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin"
            src={`https://www.youtube-nocookie.com/embed/${tube.id || "videoseries"}?autoplay=1&playsinline=1&enablejsapi=1${tube.list ? `&list=${tube.list}` : ""}`} />
        </aside>
      )}
    </>
  );
}

/** What is on, in the bar over every page. There while something plays, and gone when it doesn't. */
export function SoundChip({ className = "" }: { className?: string }) {
  const { on, now, going, mix, songs } = useSound(), s = useSound.getState;
  if (!on && !now) return null;
  const name = now?.kind === "song" ? songs?.find((x) => x.id === now.id)?.title : now?.kind === "radio" ? now.station.name : now?.kind === "tube" ? now.tube.name : null, live = on || going;
  return (
    <span className={`snd-chip ${live ? "live" : ""} ${className}`}>
      <button onClick={() => { if (live) { if (going) s().toggle(); if (on) s().stop(); } else if (now) s().toggle(); else s().flip(); }} aria-label={live ? "Pause" : "Play"}>{live ? <Pause aria-hidden /> : <Play aria-hidden />}</button>
      <Link href="/sound">{name ?? mix.name}</Link>
      {now?.kind === "song" && <button onClick={() => s().skip(1)} aria-label="Next song"><SkipForward aria-hidden /></button>}
    </span>
  );
}
