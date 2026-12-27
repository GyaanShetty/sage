"use client";

import { memo, useMemo, useRef } from "react";
import { GROUP_ORDER, PAGES } from "@/features/shell/components/pages";
import type { Reading } from "./use-telemetry";

/**
 * Every page, on one ring.
 *
 * The chosen one is always at three o'clock, where its name reads straight
 * across and the panel beside it begins. The ring turns under it.
 */

const GAP = 4; // degrees between groups
const EACH = (360 - GROUP_ORDER.length * GAP) / PAGES.length;
const INNER = 286, OUTER = 448;

export interface Slot { from: number; to: number; mid: number }

/** Where each page sits, in degrees, before the ring is turned. */
export const SLOTS: Slot[] = (() => {
  const out: Slot[] = [];
  let at = 0;
  PAGES.forEach((p, i) => {
    if (i && p.group !== PAGES[i - 1].group) at += GAP;
    out.push({ from: at, to: at + EACH, mid: at + EACH / 2 });
    at += EACH;
  });
  return out;
})();

const ARCS = GROUP_ORDER.map((name) => {
  const first = PAGES.findIndex((p) => p.group === name);
  const last = PAGES.findLastIndex((p) => p.group === name);
  return { name, from: SLOTS[first].from, to: SLOTS[last].to };
});

/** The shortest way round from where the ring is to `slot` at three o'clock. */
export function turnTo(turn: number, slot: number): number {
  const goal = -SLOTS[slot].mid;
  return turn + ((((goal - turn) % 360) + 540) % 360) - 180;
}

/** The page nearest three o'clock at this turn. */
export function slotAt(turn: number): number {
  const at = ((-turn % 360) + 360) % 360;
  let best = 0, near = Infinity;
  SLOTS.forEach((s, i) => {
    const d = Math.abs(((s.mid - at + 540) % 360) - 180);
    if (d < near) { near = d; best = i; }
  });
  return best;
}

const RAD = Math.PI / 180;
// Rounded, so the server and the browser write the same path.
const pt = (r: number, a: number) => `${(Math.cos(a * RAD) * r).toFixed(2)} ${(Math.sin(a * RAD) * r).toFixed(2)}`;
const wedge = (r0: number, r1: number, from: number, to: number) => {
  const big = to - from > 180 ? 1 : 0;
  return `M${pt(r0, from)}L${pt(r1, from)}A${r1} ${r1} 0 ${big} 1 ${pt(r1, to)}L${pt(r0, to)}A${r0} ${r0} 0 ${big} 0 ${pt(r0, from)}Z`;
};

interface Props {
  turn: number;
  chosen: number;
  /** Which pages match what has been typed. Null when nothing has. */
  matches: Set<string> | null;
  readings: Record<string, Reading>;
  here: string;
  onPeek: (i: number | null) => void;
  onOpen: (i: number) => void;
  onTurn: (turn: number, settle: boolean) => void;
}

export const Dial = memo(function Dial({ turn, chosen, matches, readings, here, onPeek, onOpen, onTurn }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ x: number; y: number; angle: number; turn: number; moved: boolean } | null>(null);
  const spun = useRef(false);

  const angleOf = (e: React.PointerEvent) => {
    const b = svg.current!.getBoundingClientRect();
    return Math.atan2(e.clientY - (b.top + b.height / 2), e.clientX - (b.left + b.width / 2)) / RAD;
  };

  const down = (e: React.PointerEvent) => {
    spun.current = false;
    drag.current = { x: e.clientX, y: e.clientY, angle: angleOf(e), turn, moved: false };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      // Captured only once it is a drag. Capturing on the way down would take
      // the click away from the page under the finger.
      d.moved = true; spun.current = true;
      svg.current?.setPointerCapture(e.pointerId);
    }
    const now = angleOf(e);
    let by = now - d.angle;
    if (by > 180) by -= 360; else if (by < -180) by += 360;
    d.angle = now; d.turn += by;
    onTurn(d.turn, false);
  };
  const up = () => { const d = drag.current; drag.current = null; if (d?.moved) onTurn(d.turn, true); };

  const slots = useMemo(() => PAGES.map((p, i) => ({ p, ...SLOTS[i], d: wedge(INNER, OUTER, SLOTS[i].from + 0.35, SLOTS[i].to - 0.35) })), []);

  return (
    // The same pages are in the list beside it as real options, so this is the
    // picture of them and is left out of the reading order.
    <svg
      ref={svg} className="dial" viewBox="-535 -535 1070 1070" aria-hidden
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onPointerLeave={() => onPeek(null)}
    >
      <circle className="dial-edge" r={OUTER + 7} />
      <circle className="dial-edge" r={INNER - 7} />
      <g className="dial-turn" style={{ transform: `rotate(${turn}deg)` }} data-held={drag.current?.moved || undefined}>
        {ARCS.map((a) => {
          const mid = (a.from + a.to) / 2;
          const facing = ((mid + turn) % 360 + 360) % 360;
          const low = facing > 0 && facing < 180; // under the middle, so the word runs the other way
          const r = 264;
          return (
            <g key={a.name} className="dial-group">
              <path d={`M${pt(276, a.from + 0.6)}A276 276 0 0 1 ${pt(276, a.to - 0.6)}`} />
              <text transform={`rotate(${mid}) translate(${r} 0) rotate(${low ? -90 : 90})`} dy="0.35em">{a.name}</text>
            </g>
          );
        })}
        {slots.map((s, i) => {
          const facing = ((s.mid + turn) % 360 + 360) % 360;
          const back = facing > 90 && facing < 270;
          const read = readings[s.p.href];
          const out = matches && !matches.has(s.p.href);
          return (
            <g
              key={s.p.href}
              className={`dial-page${i === chosen ? " on" : ""}${out ? " out" : ""}${here === s.p.href ? " here" : ""}`}
              style={{ "--i": i } as React.CSSProperties}
              onPointerEnter={() => { if (!drag.current?.moved) onPeek(i); }}
              onClick={() => { if (!spun.current) onOpen(i); }}
            >
              <path d={s.d} />
              <g transform={`rotate(${s.mid})`}>
                <g transform={`translate(${INNER + 20} 0) rotate(${-(s.mid + turn)})`} className="dial-ico">
                  <s.p.icon x={-9} y={-9} width={18} height={18} strokeWidth={1.6} />
                </g>
                <text className="dial-name" transform={back ? `rotate(180 ${INNER + 38 + 60} 0)` : undefined} x={back ? INNER + 38 + 120 : INNER + 38} textAnchor={back ? "end" : "start"} dy="0.35em">{s.p.label}</text>
                {read && (
                  <text className={`dial-read${read.late ? " late" : ""}`} transform={back ? `rotate(180 ${OUTER + 16} 0)` : undefined} x={OUTER + 16} textAnchor={back ? "end" : "start"} dy="0.35em">{read.value}</text>
                )}
              </g>
            </g>
          );
        })}
      </g>
      {/* Fixed, while the ring turns: what is at three o'clock is what opens. */}
      <g className="dial-lock">
        <path d={`M${pt(OUTER + 12, -7)}A${OUTER + 12} ${OUTER + 12} 0 0 1 ${pt(OUTER + 12, 7)}`} />
        <path d={`M${INNER - 24} -7L${INNER - 12} 0L${INNER - 24} 7`} />
      </g>
    </svg>
  );
});
