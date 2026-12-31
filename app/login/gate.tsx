"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MARK_PATH } from "@/features/glyphs/mark-shape";
import type { Area } from "@/features/glyphs/shapes";
import { useGlyphs } from "@/features/glyphs/use-glyphs";
import { APP_NAME } from "@/lib/config";
import { isCalm } from "@/lib/ease";
import { sound } from "@/lib/sound";

export const OPEN_MS = 1150;
const where = (w: number, h: number): Area => (h > w ? { x: 0.02, y: 0.08, w: 0.96, h: 0.6 } : { x: 0.1, y: 0.03, w: 0.8, h: 0.74 });

/**
 * The way in.
 *
 * Loose characters come out of the dark and land as the name, and the name
 * turns into the mark. Each letter typed sends a wave through it. A wrong
 * password knocks the type out of line. The right one and all of it flies
 * past you, and Home catches it.
 */
export function Gate({ typed, busy, bad, open }: { typed: number; busy: boolean; bad: boolean; open: boolean }) {
  const box = useRef<HTMLDivElement>(null), was = useRef(0), [ready, setReady] = useState(false);
  const { ok, g, show } = useGlyphs(box, { area: where, cell: 7, onReady: () => setReady(true) });
  const wave = useCallback((s: number) => { const b = box.current; if (b && !isCalm()) { const tall = b.clientHeight > b.clientWidth; g.current?.wave(b.clientWidth / 2, b.clientHeight * (tall ? 0.38 : 0.4), s); } }, [g]);

  useEffect(() => {
    if (!ready) return;
    if (isCalm()) { void show({ id: "mark" }); return; }
    g.current?.ahead({ id: "mark" }); void show({ id: "word", text: APP_NAME }, 1.5);
    const t = setTimeout(() => void show({ id: "mark" }, 1.9), 2150);
    return () => clearTimeout(t);
  }, [ready, show, g]);
  // Only how many, never which.
  useEffect(() => { if (typed !== was.current) { if (typed > was.current) wave(1); was.current = typed; } });
  useEffect(() => { if (bad && g.current && !isCalm()) g.current.jolt = 1; }, [bad, g]);
  useEffect(() => { if (!busy) return; wave(0.8); const t = setInterval(() => wave(0.8), 900); return () => clearInterval(t); }, [busy, wave]);
  useEffect(() => { if (open && !isCalm()) g.current?.burst(OPEN_MS / 1000); }, [open, g]);

  return (
    <>
      <h1 className="sr-only">{APP_NAME}</h1>
      <div ref={box} className="gt" aria-hidden onClick={() => { sound.tick(); wave(1); }} />
      {ok === false && <svg className="gt-still" viewBox="0 0 100 100" aria-hidden><path d={MARK_PATH} fillRule="evenodd" fill="currentColor" /></svg>}
    </>
  );
}
