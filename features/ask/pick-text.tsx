"use client";

import { useEffect, useRef, useState } from "react";
import { MessageSquareQuote, Sparkles } from "lucide-react";
import { usePathname } from "next/navigation";
import { askSage } from "./store";
import "./ask.css";

const LEAST = 4, MOST = 1800;

/** Pick out words on any page and ask about those. Pointer only: a phone puts its own menu there. */
export function PickText() {
  const [at, setAt] = useState<{ x: number; y: number; text: string; under: boolean } | null>(null), path = usePathname(), box = useRef<HTMLDivElement>(null);
  useEffect(() => setAt(null), [path]);
  useEffect(() => {
    if (matchMedia("(pointer: coarse)").matches) return;
    const look = (e: Event) => {
      if (box.current?.contains(e.target as Node)) return;
      // After the browser has settled what is picked: a click clears it a moment later.
      setTimeout(() => {
        const s = getSelection(), text = s?.toString().replace(/[ \t]+/g, " ").replace(/\n{2,}/g, "\n").trim() ?? "", from = s?.anchorNode?.parentElement;
        const field = document.activeElement?.matches("input, textarea, [contenteditable='true']");
        if (!s || s.isCollapsed || text.length < LEAST || field || !from?.closest("main") || from.closest(".bd, .rd-doc, [contenteditable='true'], .cl-editor")) { setAt(null); return; }
        const r = s.getRangeAt(0).getBoundingClientRect(), under = r.top < 90;
        setAt({ x: Math.max(120, Math.min(innerWidth - 120, r.left + r.width / 2)), y: under ? Math.min(innerHeight - 60, r.bottom + 10) : r.top - 10, text: text.slice(0, MOST), under });
      }, 0);
    };
    const gone = () => setAt(null);
    document.addEventListener("pointerup", look); document.addEventListener("keyup", look); document.addEventListener("scroll", gone, true);
    return () => { document.removeEventListener("pointerup", look); document.removeEventListener("keyup", look); document.removeEventListener("scroll", gone, true); };
  }, []);
  if (!at) return null;
  const done = (f: () => void) => { f(); setAt(null); getSelection()?.removeAllRanges(); };
  return (
    <div className={`ak-pick${at.under ? " under" : ""}`} ref={box} style={{ left: at.x, top: at.y }} role="toolbar" aria-label="About the words you picked" onPointerDown={(e) => e.preventDefault()}>
      <button onClick={() => done(() => askSage({ quote: at.text }))}><MessageSquareQuote aria-hidden /> Ask about this</button>
      <button onClick={() => done(() => askSage({ say: `${at.text.split("\n").map((l) => `> ${l}`).join("\n")}\n\nExplain this simply.` }))}><Sparkles aria-hidden /> Explain</button>
    </div>
  );
}
