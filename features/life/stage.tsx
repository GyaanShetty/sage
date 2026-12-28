"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { AREAS } from "@/core/life";
import type { Block, Cell, Shape } from "./block";

const ROWS = AREAS.length;

/** The block, or the same cells flat where a browser can't draw in 3D. */
export function Stage({ shape, labels, say, onRow, onCell, onEnter }: {
  shape: Shape; labels: string[]; say: (c: Cell) => string;
  onRow: (r: number) => void; onCell: (c: Cell | null) => void; onEnter: (c: Cell) => void;
}) {
  const box = useRef<HTMLDivElement>(null), tip = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLElement | null)[]>([]), cols = useRef<(HTMLElement | null)[]>([]);
  const block = useRef<Block | null>(null);
  const [mode, setMode] = useState<"wait" | "deep" | "flat">("wait");
  const now = useRef({ shape, say, onCell, onEnter });
  now.current = { shape, say, onCell, onEnter };

  useEffect(() => {
    let gone = false;
    // Fetched here, so only this page pays for a 3D library.
    void import("./block").then(({ createBlock }) => {
      if (gone || !box.current) return;
      block.current = createBlock(box.current, rows.current as HTMLElement[], cols.current as HTMLElement[], {
        hover(c, x, y) {
          const t = tip.current, b = box.current;
          if (!t || !b) return;
          t.hidden = !c;
          if (c) { t.textContent = now.current.say(c); t.style.transform = `translate(${Math.max(4, Math.min(x + 14, b.clientWidth - t.offsetWidth - 4))}px,${Math.max(4, y - 36)}px)`; }
        },
        pick(c, twice) { if (c && twice) now.current.onEnter(c); else now.current.onCell(c); },
      });
      block.current.set(now.current.shape);
      setMode("deep");
    }).catch(() => { if (!gone) setMode("flat"); });
    return () => { gone = true; block.current?.dispose(); block.current = null; };
  }, []);
  useEffect(() => { block.current?.set(shape); }, [shape]);

  const key = (e: KeyboardEvent) => {
    const by = ({ ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] } as Record<string, Cell>)[e.key];
    if (e.target !== e.currentTarget) return;
    if (by) {
      e.preventDefault();
      const [r, i] = shape.cell ?? [shape.row ?? 0, shape.now >= 0 ? shape.now : shape.n - 1];
      onCell(shape.cell ? [(r + by[0] + ROWS) % ROWS, Math.min(shape.n - 1, Math.max(0, i + by[1]))] : [r, i]);
    } else if (e.key === "Enter" && shape.cell) { e.preventDefault(); onEnter(shape.cell); }
  };

  return (
    <div
      ref={box} className="life-stage" data-mode={mode} tabIndex={0} role="group" onKeyDown={key}
      aria-label={`Seven areas across ${shape.n} ${shape.n === 52 ? "weeks" : shape.n === 7 ? "days" : "hours"}. Arrow keys move, Enter opens.`}
    >
      <div className="life-labs">
        {AREAS.map((a, r) => <button key={a.id} ref={(e) => { rows.current[r] = e; }} className="life-row" aria-pressed={shape.row === r} onClick={() => onRow(r)}>{a.name}</button>)}
        {Array.from({ length: 52 }, (_, i) => <span key={i} ref={(e) => { cols.current[i] = e; }} className={`life-col${i === shape.now ? " now" : (shape.n === 52 && i % 8 === 7) || (shape.n === 7 && i % 2) ? " alt" : ""}`} hidden={!labels[i]} aria-hidden>{labels[i] ?? ""}</span>)}
      </div>
      {mode === "flat" && (
        <div className="life-flat" style={{ ["--n" as string]: shape.n }}>
          {shape.values.flatMap((row, r) => [<b key={r}>{AREAS[r].name}</b>, ...row.slice(0, shape.n).map((v, i) => (
            <button
              key={`${r}-${i}`} tabIndex={-1} title={say([r, i])} aria-label={say([r, i])} onClick={() => onCell([r, i])} onDoubleClick={() => onEnter([r, i])}
              className={shape.cell?.[0] === r && shape.cell[1] === i ? "sel" : v === null ? "none" : i === shape.now ? "now" : shape.judge && v < 1 / 3 ? "low" : ""}
            ><i style={{ height: `${v === null ? 6 : Math.max(10, v * 100)}%` }} /></button>
          ))])}
        </div>
      )}
      <p className="sr-only" role="status">{shape.cell ? say(shape.cell) : ""}</p>
      <div ref={tip} className="life-tip" hidden />
    </div>
  );
}
