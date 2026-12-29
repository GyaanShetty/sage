import type { Sketch } from "@/core/board/starts";

/** The board itself, small. */
export function Drawing({ of: s }: { of: Sketch | null }) {
  if (!s) return <span className="bd-thumb" aria-hidden />;
  const w = Math.max(s.view[2], s.view[3]) / 220;
  return (
    <svg className="bd-thumb" viewBox={s.view.join(" ")} preserveAspectRatio="xMidYMid meet" aria-hidden>
      {s.lines.map(([x1, y1, x2, y2], i) => <path key={`l${i}`} className="ln" d={`M${x1} ${y1}C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`} strokeWidth={w * 1.3} />)}
      {s.boxes.map(([x, y, bw, bh, k], i) => k === 2 ? <ellipse key={i} className="bx" cx={x + bw / 2} cy={y + bh / 2} rx={bw / 2} ry={bh / 2} /> : <rect key={i} className={k ? "fr" : "bx"} x={x} y={y} width={bw} height={bh} rx={w * 4} strokeWidth={w} />)}
      {s.ink.map((p, i) => <polyline key={`i${i}`} className="ink" points={p.join(" ")} strokeWidth={w * 1.6} />)}
    </svg>
  );
}
