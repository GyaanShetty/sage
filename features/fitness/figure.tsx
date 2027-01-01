"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { Muscle } from "@/core/health/lift";
import { GUIDE } from "@/core/fitness/muscles";
import { JOINTS, type JointId } from "@/core/fitness/joints";

type Paths = Record<string, string>;
/** Where each name's line ends on the body, in the drawing's own units. */
const FRONT: [Muscle, number, number][] = [["neck", 338, 288], ["deltoids", 218, 348], ["chest", 300, 372], ["biceps", 206, 452], ["obliques", 274, 520], ["forearm", 156, 590], ["abs", 336, 610], ["adductors", 318, 760], ["quadriceps", 272, 850], ["tibialis", 290, 1090]];
const BACK: [Muscle, number, number][] = [["trapezius", 1112, 330], ["triceps", 1246, 460], ["upper-back", 1172, 450], ["lower-back", 1128, 590], ["gluteal", 1150, 700], ["hamstring", 1160, 880], ["calves", 1160, 1090]];
const TOP = 60, TALL = 1330, WIDE = 1348, LEFT = 50;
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
            const y = TOP + (l.at / 100) * TALL, edge = l.back ? LEFT + WIDE : LEFT;
            return <g key={l.m} className={`ft-lead${hot === l.m ? " on" : ""}`}><polyline points={`${edge},${y} ${l.back ? edge - 18 : edge + 18},${y} ${l.x},${l.y}`} /><circle cx={l.x} cy={l.y} r="5" /></g>;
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

/** Each joint on the front of the body. Those with two are drawn twice, either side of the middle line. */
const MID = 364;
const AT: Record<JointId, [number, number, number]> = { neck: [MID, 296, 26], shoulder: [256, 352, 30], elbow: [194, 524, 24], back: [MID, 590, 38], wrist: [141, 690, 20], hip: [290, 712, 34], knee: [289, 980, 32], ankle: [286, 1218, 24] };
const LEFTS: JointId[] = ["neck", "elbow", "hip", "ankle"];
const spots = (id: JointId) => { const [x, y, r] = AT[id]; return x === MID ? [[x, y, r]] : [[x, y, r], [2 * MID - x, y, r]]; };

/** The body with its joints marked. With `pick` the names beside it are buttons; without, it is only a picture. */
export function Jointed({ on, pick, say }: { on: JointId[]; pick?: (id: JointId) => void; say?: (id: JointId) => string }) {
  const [art, setArt] = useState<Paths | null>(null), [over, setOver] = useState<JointId | null>(null);
  useEffect(() => { let live = true; void import("@/features/health/figure-data").then((m) => live && setArt(m.FRONT)); return () => { live = false; }; }, []);
  const lit = (id: JointId) => on.includes(id) || over === id;
  const svg = (
    <svg className={pick ? "" : "ft-lit"} viewBox={`43 ${TOP} 643 ${TALL}`} aria-hidden>
      {art && Object.entries(art).map(([slug, d]) => <path key={slug} d={d} className="still" />)}
      {JOINTS.map(({ id }) => <g key={id} className={`ft-joint${lit(id) ? " on" : ""}`} onClick={pick && (() => pick(id))} onPointerEnter={(e) => e.pointerType === "mouse" && pick && setOver(id)} onPointerLeave={() => setOver(null)}>
        {pick && (() => { const l = LEFTS.includes(id), [x, y, r] = spots(id).at(l ? 0 : -1)!; return <line x1={l ? 43 : 686} x2={l ? x - r : x + r} y1={y} y2={y} />; })()}
        {spots(id).map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>)}
    </svg>
  );
  if (!pick) return svg;
  return (
    <div className="ft-body"><div className="ft-fig ft-joints">{svg}
      {JOINTS.map((j) => <button key={j.id} type="button" className={`ft-name${LEFTS.includes(j.id) ? "" : " r"}`} style={{ top: `${((AT[j.id][1] - TOP) / TALL) * 100}%` }} aria-pressed={on.includes(j.id)} onClick={() => pick(j.id)} onPointerEnter={(e) => e.pointerType === "mouse" && setOver(j.id)} onPointerLeave={() => setOver(null)}><b>{j.name}</b><small>{say?.(j.id)}</small></button>)}
    </div></div>
  );
}
