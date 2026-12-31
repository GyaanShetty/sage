"use client";

import { warm } from "@/lib/share";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { HOME_KEYS, JUMPS } from "@/lib/jumps";
import "./jump-keys.css";

/** How long g waits for its letter. */
const WAIT = 1200;

function typing(t: EventTarget | null) {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** g and a letter goes to a page. ? shows which letters. */
export function JumpKeys() {
  const router = useRouter();
  const [armed, setArmed] = useState(false);
  const [sheet, setSheet] = useState(false);
  const since = useRef(0);
  const box = useRef<HTMLDialogElement>(null);

  // A real dialog: the browser keeps focus inside it and closes it on Escape.
  useEffect(() => {
    if (sheet) box.current?.showModal(); else box.current?.close();
  }, [sheet]);

  useEffect(() => {
    let timer = 0;
    const disarm = () => { since.current = 0; window.clearTimeout(timer); setArmed(false); };
    const on = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || typing(e.target)) return;
      if (since.current && Date.now() - since.current < WAIT) {
        const hit = JUMPS.find((j) => j.key === e.key.toLowerCase());
        disarm();
        // The second key belongs to the jump. Without this the home page would
        // also read "g n" as "new task".
        e.stopPropagation();
        if (hit) { e.preventDefault(); setSheet(false); warm(hit.href); router.push(hit.href); }
        return;
      }
      if (e.key === "g") {
        since.current = Date.now(); setArmed(true);
        timer = window.setTimeout(disarm, WAIT);
      } else if (e.key === "?") { e.preventDefault(); setSheet((v) => !v); }
    };
    const open = () => setSheet(true);
    // Capture, so it is asked before any page's own keys.
    window.addEventListener("keydown", on, true);
    window.addEventListener("sage:keys", open);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", on, true); window.removeEventListener("sage:keys", open); };
  }, [router]);

  return (
    <>
      {armed && !sheet && (
        <div className="jk-hint" role="status"><kbd>g</kbd> then a letter. <kbd>?</kbd> lists them.</div>
      )}
      <dialog ref={box} className="jk-box" aria-labelledby="jk-title" onClose={() => setSheet(false)} onClick={(e) => { if (e.target === box.current) setSheet(false); }}>
        <header><h2 id="jk-title">Keyboard</h2><button onClick={() => setSheet(false)} aria-label="Close"><X size={16} aria-hidden /></button></header>
        <div className="jk">
          <section>
            <h3>Go to a page: <kbd>g</kbd> then</h3>
            <ul>{JUMPS.map((j) => (
              <li key={j.key}><button onClick={() => { setSheet(false); router.push(j.href); }}><kbd>{j.key}</kbd>{j.label}</button></li>
            ))}</ul>
          </section>
          <section>
            <h3>Anywhere</h3>
            <ul><li><kbd>Ctrl K</kbd>Search and run commands</li><li><kbd>Ctrl J</kbd>Ask about this page</li><li><kbd>+</kbd>Add anything</li><li><kbd>?</kbd>This list</li></ul>
            <h3>On the home page</h3>
            <ul>{HOME_KEYS.map((k) => <li key={k.key}><kbd>{k.key}</kbd>{k.label}</li>)}</ul>
          </section>
        </div>
      </dialog>
    </>
  );
}
