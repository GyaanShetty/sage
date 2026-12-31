"use client";

import { memo, useMemo, useRef } from "react";
import { GROUP_ORDER, PAGES } from "@/features/shell/components/pages";
import type { Reading } from "./use-telemetry";

/**
 * Every page, on one ring: the names and nothing else.
 *
 * The chosen one is always at three o'clock, where it reads straight across
 * and the panel beside it begins. The ring turns under it, and the names fade
 * the further round they are.
 */

const GAP = 5; // degrees between groups
const EACH = (360 - GROUP_ORDER.length * GAP) / PAGES.length;
const INNER = 250, OUTER = 470, NAME = 296;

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
      ref={svg} className="dial" viewBox="-470 -470 940 940" aria-hidden
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onPointerLeave={() => onPeek(null)}
    >
      <g className="dial-turn" style={{ transform: `rotate(${turn}deg)` }} data-held={drag.current?.moved || undefined}>
        {slots.map((s, i) => {
          const facing = ((s.mid + turn) % 360 + 360) % 360, off = Math.min(facing, 360 - facing);
          const back = facing > 90 && facing < 270;
          return (
            <g
              key={s.p.href}
              className={`dial-page${i === chosen ? " on" : ""}${matches && !matches.has(s.p.href) ? " out" : ""}${here === s.p.href ? " here" : ""}`}
              style={{ "--o": (0.94 - 0.38 * Math.min(1, off / 130)).toFixed(2) } as React.CSSProperties}
              onPointerEnter={() => { if (!drag.current?.moved) onPeek(i); }}
              onClick={() => { if (!spun.current) onOpen(i); }}
            >
              <path d={s.d} />
              <g transform={`rotate(${s.mid})`}>
                {readings[s.p.href]?.late && <circle className="dial-late" cx={NAME - 16} r={3.4} />}
                <text transform={back ? `rotate(180 ${NAME} 0)` : undefined} x={NAME} textAnchor={back ? "end" : "start"} dy="0.35em">{s.p.label}</text>
              </g>
            </g>
          );
        })}
      </g>
    </svg>
  );
});
