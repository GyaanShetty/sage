"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Scenery } from "@/components/kit";
import { STARTS, startBoard, sketchOf, type Sketch } from "@/core/board/starts";
import type { BoardSummary } from "@/core/board/types";
import { agoSaid } from "@/lib/ago";
import "@/components/page.css";
import "./board.css";

/** The board itself, small. */
function Drawing({ of: s }: { of: Sketch | null }) {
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

/** Every board, the last one worked on first, and five ways to begin another. */
export function BoardIndex({ initial }: { initial: (BoardSummary & { sketch: Sketch | null })[] }) {
  const [boards, setBoards] = useState(initial);
  const [busy, setBusy] = useState(""), [note, setNote] = useState("");
  const [shapes] = useState(() => STARTS.map((s) => ({ ...s, sketch: sketchOf(startBoard("", s.id)) })));
  const router = useRouter();

  const create = async (start: string, name: string) => {
    setBusy(start); setNote("");
    const j = await fetch("/api/board", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title: start === "blank" ? `Board ${boards.length + 1}` : name, start }) }).then((r) => r.json()).catch(() => null);
    // Straight into it: adding a board to a list is a second click to reach the thing just asked for.
    if (j?.ok) router.push(`/board/${j.data.id}`);
    else { setNote("The board was not made. Try it again."); setBusy(""); }
  };
  const remove = async (id: string, title: string) => {
    if (!confirm(`Delete "${title}"? The drawing cannot be recovered.`)) return;
    const before = boards;
    setNote(""); setBoards((b) => b.filter((x) => x.id !== id));
    const r = await fetch(`/api/board?id=${encodeURIComponent(id)}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setBoards(before); setNote(`"${title}" was not deleted. Try it again.`); }
  };

  return (
    <div className="k-page bdx">
      <Scenery plate="rig">
        <div>
          <h1 className="k-h1">{boards.length ? `${boards.length} board${boards.length === 1 ? "" : "s"}` : "Put it on the wall"}</h1>
          <p className="k-sub">Draw, write, drop pictures in, and join them up. The sheet never runs out.</p>
        </div>
        <div className="bd-starts" role="group" aria-label="Start a board">
          {shapes.map((s) => <button key={s.id} onClick={() => void create(s.id, s.name)} disabled={!!busy}><Drawing of={s.sketch} /><b>{s.name}{busy === s.id && <i className="spin-b" />}</b><small>{s.say}</small></button>)}
        </div>
      </Scenery>
      {note && <p className="k-err" role="alert">{note}</p>}
      {boards.length > 0 && (
        <div className="bd-ix">
          {boards.map((b) => (
            <article key={b.id} className="k-card">
              <Link href={`/board/${b.id}`}><Drawing of={b.sketch} /><h2>{b.title}</h2></Link>
              <footer><span className="k-note">{[b.nodes ? `${b.nodes} thing${b.nodes === 1 ? "" : "s"}` : "", b.strokes ? `${b.strokes} drawn` : "", agoSaid(b.updatedAt)].filter(Boolean).join(", ")}</span><button className="act icon" onClick={() => void remove(b.id, b.title)} aria-label={`Delete ${b.title}`} title="Delete"><Trash2 aria-hidden /></button></footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
