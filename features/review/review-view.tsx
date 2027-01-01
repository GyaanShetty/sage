"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { Maths } from "@/components/maths";
import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { notifyDataChanged } from "@/lib/live";
import "@/features/dashboard/command.css";
import "./review.css";

interface Card { id: string; front: string; back: string; source: string; from?: string; ahead: number[]; /** Missed a moment ago. It is only shown, and the answer is not counted twice. */ second?: true }
interface Pile { cards: Card[]; total: number; due: number; fresh: number; known: number | null; week: number[] }

const GRADES = [["Again", 2], ["Hard", 3], ["Good", 4], ["Easy", 5]] as const;
const gap = (d: number) => (d < 30 ? `${d} day${d === 1 ? "" : "s"}` : d < 360 ? `${Math.round(d / 30.4)} mo` : "1 year");
const dayName = (i: number) => (i === 0 ? "Today" : new Date(Date.now() + i * 864e5).toLocaleDateString("en-GB", { weekday: "short" }));

export function ReviewView() {
  const [pile, setPile] = useState<Pile | null>(null), [cards, setCards] = useState<Card[]>([]), [i, setI] = useState(0), [flipped, setFlipped] = useState(false);
  const [genning, setGenning] = useState(false), [done, setDone] = useState(0), [bad, setBad] = useState("");
  const load = useCallback(async () => {
    const j = await fetch("/api/review", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
    if (!j?.ok) { setBad("Your cards did not load."); return; }
    setBad(""); setPile(j.data as Pile); setCards((j.data as Pile).cards); setI(0); setFlipped(false); setDone(0);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const card = cards[i], left = cards.length - i;
  const answer = (g: number) => {
    if (!card || !flipped) return;
    setFlipped(false); setI(i + 1);
    if (card.second) return;
    setDone((n) => n + 1);
    // Missed ones come round once more before the end, while they are still warm.
    if (g < 3) setCards((c) => [...c, { ...card, second: true }]);
    void fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: card.id, grade: g }), keepalive: true })
      .then((r) => r.ok).catch(() => false).then((ok) => { if (ok) notifyDataChanged("review"); else setBad(`“${card.front.slice(0, 60)}” was not saved, so it will be asked again.`); });
  };
  const generate = async () => {
    setGenning(true); setBad("");
    const j = await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "generate" }) }).then((r) => r.json()).catch(() => null);
    setGenning(false); await load();
    if (!j?.ok) setBad("No cards were made. Try it again."); else if (!j.data.generated) setBad("There was nothing new to make cards from today.");
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (!card || e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest?.("input, textarea, [contenteditable=true], [role=dialog]")) return;
    const n = Number(e.key);
    if (e.key === " " && !(e.target as HTMLElement).closest?.("button")) { e.preventDefault(); setFlipped(!flipped); }
    else if (flipped && n >= 1 && n <= 4) { e.preventDefault(); answer(GRADES[n - 1][1]); }
  };
  useEffect(() => { const f = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);

  const most = Math.max(1, ...(pile?.week ?? []));
  return (
    <div className="pg">
      <PageHead title={!pile ? "Review" : left > 0 ? `${left} to go` : "Nothing due"} facts={[pile && `${pile.total} card${pile.total === 1 ? "" : "s"}`, pile?.known != null && `you know about ${Math.round(pile.known * 100)}% of them right now`, done > 0 && `${done} done just now`]}>
        <button onClick={() => void generate()} disabled={genning} className="act go">{genning ? <i className="spin-b" /> : <Sparkles aria-hidden />} Make cards from today</button>
      </PageHead>
      {bad && <p className="rv-bad" role="alert">{bad} {!pile && <button className="act" onClick={() => void load()}>Try again</button>}</p>}
      {!pile && !bad && <div className="mb-load"><Loader2 className="size-5 animate-spin" /></div>}

      {pile && !cards.length && <Standby sight="orbits" title="All caught up">New cards come from your morning reading, your notes and your lectures. Each one returns just before you would have forgotten it.</Standby>}
      {card && (
        <div className="rv-stage">
          <button key={`${card.id}${card.second ?? ""}`} className="rv-card" onClick={() => setFlipped(!flipped)} aria-live="polite">
            <span className="rv-src">{card.second ? "once more" : card.from?.startsWith("/reader?") ? <Link href={card.from}>{card.source}</Link> : card.source}</span>
            <span className="rv-face"><span className={flipped ? "rv-was" : "rv-q"}><Maths text={card.front} /></span>{flipped ? <span className="rv-a"><Maths text={card.back} /></span> : <span className="rv-hint">Press for the answer</span>}</span>
          </button>
          <div className="rv-grades" data-off={!flipped || undefined}>
            {card.second ? <button className="rv-g" disabled={!flipped} onClick={() => answer(4)}>Got it</button>
              : GRADES.map(([name, g], n) => <button key={name} className="rv-g" disabled={!flipped} title={`${n + 1} on the keyboard`} onClick={() => answer(g)}><b>{name}</b><small>{gap(card.ahead[n])}</small></button>)}
          </div>
        </div>
      )}
      {pile && cards.length > 0 && !card && <Standby sight="orbits" title={`${done} card${done === 1 ? "" : "s"} done`} actions={<button onClick={() => void load()} className="act">Check for more</button>}>Each comes back when you would be about one in ten likely to have lost it.</Standby>}

      {pile && pile.total > 0 && (
        <section className="rv-week" aria-label="Cards coming back this week">
          {pile.week.map((n, d) => <div key={d}><i style={{ height: `${(n / most) * 100}%` }} aria-hidden /><b>{n}</b><small>{dayName(d)}</small></div>)}
        </section>
      )}
    </div>
  );
}
