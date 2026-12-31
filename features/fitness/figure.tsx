"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Muscle } from "@/core/health/lift";
import { GUIDE } from "@/core/fitness/muscles";

type Paths = Record<string, string>;
/** Where each name's line ends on the body, in the drawing's own units. */
const FRONT: [Muscle, number, number][] = [["neck", 338, 288], ["deltoids", 218, 348], ["chest", 300, 372], ["biceps", 206, 452], ["obliques", 274, 520], ["forearm", 156, 590], ["abs", 336, 610], ["adductors", 318, 760], ["quadriceps", 272, 850], ["tibialis", 290, 1090]];
const BACK: [Muscle, number, number][] = [["trapezius", 1112, 330], ["triceps", 1246, 460], ["upper-back", 1172, 450], ["lower-back", 1128, 590], ["gluteal", 1150, 700], ["hamstring", 1160, 880], ["calves", 1160, 1090]];
const TOP = 60, TALL = 1330, WIDE = 1256, LEFT = 96;
/** The names are spread evenly and in order, so no two lines cross. */
const place = (list: [Muscle, number, number][]) => list.map(([m, x, y], i) => ({ m, x, y, at: 9 + (i * 80) / (list.length - 1) }));
const LABELS = [...place(FRONT).map((l) => ({ ...l, back: false })), ...place(BACK).map((l) => ({ ...l, back: true }))];
const MUSCLES = new Set(Object.keys(GUIDE));

/**
 * The body, front and back, with a name to every part.
 *
 * `shade` runs from nought to one and is how full a muscle's week is. The names
 * are the buttons; the body underneath does the same for a mouse or a thumb.
 */
export function Figure({ shade, on, pick, say }: { shade: Partial<Record<Muscle, number>>; on: Muscle | null; pick: (m: Muscle) => void; say: (m: Muscle) => string }) {
  const [art, setArt] = useState<{ FRONT: Paths; BACK: Paths } | null>(null), [over, setOver] = useState<Muscle | null>(null);
  useEffect(() => { let live = true; void import("@/features/health/figure-data").then((m) => live && setArt(m)); return () => { live = false; }; }, []);
  const hot = over ?? on;
  const side = (p: Paths, back: boolean) => Object.entries(p).map(([slug, d]) => {
    if (!MUSCLES.has(slug)) return <path key={slug} d={d} className="still" />;
    const m = slug as Muscle, s = shade[m] ?? 0;
    return <path key={slug + back} d={d} className={`${m === on ? "on" : ""}${m === over ? " over" : ""}`} style={{ "--s": Math.min(1, s) } as CSSProperties} onClick={() => pick(m)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(m)} onPointerLeave={() => setOver(null)} />;
  });
  return (
    <div className="ft-body">
      <div className="ft-fig">
        <svg viewBox={`${LEFT} ${TOP} ${WIDE} ${TALL}`} aria-hidden>
          {art && <>{side(art.FRONT, false)}{side(art.BACK, true)}</>}
          {LABELS.map((l) => {
            const y = TOP + (l.at / 100) * TALL, edge = l.back ? LEFT + WIDE + 40 : LEFT - 40;
            return <g key={l.m} className={`ft-lead${hot === l.m ? " on" : ""}`}><polyline points={`${edge},${y} ${l.back ? edge - 40 : edge + 40},${y} ${l.x},${l.y}`} /><circle cx={l.x} cy={l.y} r="5" /></g>;
          })}
        </svg>
        {LABELS.map((l) => (
          <button key={l.m} type="button" className={`ft-name${l.back ? " r" : ""}`} style={{ top: `${l.at}%` }} aria-pressed={on === l.m} onClick={() => pick(l.m)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(l.m)} onPointerLeave={() => setOver(null)}>
            <b>{GUIDE[l.m].name}</b><small>{say(l.m)}</small>
          </button>
        ))}
      </div>
    </div>
  );
}

/** The figure on its own, with some of it lit. Used where the words beside it say which. */
export function Lit({ of, back }: { of: Muscle[]; back?: boolean }) {
  const [art, setArt] = useState<{ FRONT: Paths; BACK: Paths } | null>(null);
  useEffect(() => { let live = true; void import("@/features/health/figure-data").then((m) => live && setArt(m)); return () => { live = false; }; }, []);
  const p = art && (back ? art.BACK : art.FRONT);
  return <svg className="ft-lit" viewBox={`${back ? 762 : 43} 60 643 1330`} aria-hidden>{p && Object.entries(p).map(([slug, d]) => <path key={slug} d={d} className={of.includes(slug as Muscle) ? "on" : "still"} />)}</svg>;
}
