"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { Scenery } from "@/components/kit";
import { STARTS, startBoard, sketchOf, type Sketch } from "@/core/board/starts";
import type { BoardSummary } from "@/core/board/types";
import { Drawing } from "./drawing";
import { agoSaid } from "@/lib/ago";
import "@/components/page.css";
import "./board.css";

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
  // Words in, a board out, with the notes already joined up.
  const [ask, setAsk] = useState("");
  const draw = async () => {
    if (ask.trim().length < 3) return;
    setBusy("ask"); setNote("");
    const j = await fetch("/api/board/draw", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ask, save: true }) }).then((r) => r.json()).catch(() => null);
    if (j?.ok) router.push(`/board/${j.data.id}`); else { setNote(j?.error ?? "It was not drawn. Try it again."); setBusy(""); }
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
        <form className="bd-say" onSubmit={(e) => { e.preventDefault(); void draw(); }}>
          <input value={ask} onChange={(e) => setAsk(e.target.value)} disabled={!!busy} aria-label="Say what to draw" placeholder="Say what to draw: how a page loads, my week, the plan for a trip" />
          <button className="act go" disabled={!!busy || ask.trim().length < 3}>{busy === "ask" ? <i className="spin-b" /> : <Sparkles aria-hidden />} {busy === "ask" ? "Drawing" : "Draw it"}</button>
        </form>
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
