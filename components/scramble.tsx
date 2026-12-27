"use client";

import { useEffect, useRef, useState } from "react";

const GLYPHS = "ABCDEFGHKLMNPRSTUVXYZ0123456789/<>-+";

/**
 * Text that resolves out of noise when it changes.
 *
 * Only ever on a change, never on a loop, and quick: it marks that a reading is
 * new. A screen reader hears the finished words and nothing else.
 */
export function Scramble({ text, className, ms = 260 }: { text: string; className?: string; ms?: number }) {
  const [shown, setShown] = useState(text);
  const last = useRef(text);

  useEffect(() => {
    if (last.current === text) return;
    last.current = text;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setShown(text); return; }
    const from = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const done = Math.min(1, (now - from) / ms);
      const fixed = Math.floor(done * text.length);
      if (done >= 1) { setShown(text); return; }
      setShown(text.slice(0, fixed) + [...text.slice(fixed)].map((c) => (c === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(""));
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, ms]);

  return <span className={className}><span aria-hidden>{shown}</span><span className="sr-only">{text}</span></span>;
}
