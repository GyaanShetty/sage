"use client";

import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, RotateCcw, Sparkles, Check } from "lucide-react";
import { readJson } from "@/lib/share";
import "@/features/dashboard/command.css";

interface Card { id: string; front: string; back: string; source: string }

export function ReviewView() {
  const [cards, setCards] = useState<Card[] | null>(null);
  const [total, setTotal] = useState(0);
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [genning, setGenning] = useState(false);
  const [doneCount, setDoneCount] = useState(0);

  const show = useCallback((j: { data?: { cards?: Card[]; total?: number } } | null) => {
    setCards(j?.data?.cards ?? []);
    setTotal(j?.data?.total ?? 0);
    setI(0); setFlipped(false); setDoneCount(0);
  }, []);
  const load = useCallback(async () => show(await readJson("/api/review").catch(() => null)), [show]);
  useEffect(() => { load(); }, [load]);

  const card = cards?.[i];

  const grade = async (g: number) => {
    if (!card) return;
    await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: card.id, grade: g }) });
    setDoneCount((n) => n + 1);
    setFlipped(false);
    setI((x) => x + 1);
  };

  const generate = async () => {
    setGenning(true);
    await fetch("/api/review", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "generate" }) });
    setGenning(false);
    load();
  };

  const finished = cards && i >= cards.length;

  return (
    <div className="pg">
      <PageHead title={!cards ? "Review" : cards.length - i > 0 ? `${cards.length - i} to go` : "Nothing due"} facts={[`${total} card${total === 1 ? "" : "s"} in the deck`, doneCount > 0 && `${doneCount} done just now`]}>
        <button onClick={generate} disabled={genning} className="act go">{genning ? <i className="spin-b" /> : <Sparkles aria-hidden />} Make cards from today</button>
      </PageHead>

      {cards === null && <div className="mb-load"><Loader2 className="size-5 animate-spin" /></div>}

      {cards && cards.length === 0 && (
        <Standby sight="orbits" title="All caught up">New cards come from your morning reading and your notes, once a day. Each one returns just before you would have forgotten it.</Standby>
      )}

      {card && !finished && (
        <div className="rv-stage">
          <div className="rv-progress">{i + 1} / {cards.length}</div>
          <motion.button key={card.id} className="rv-card" onClick={() => setFlipped((f) => !f)} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <span className="rv-src">{card.source}</span>
            <AnimatePresence mode="wait">
              {!flipped ? (
                <motion.div key="f" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rv-face">
                  <p className="rv-q">{card.front}</p>
                  <span className="rv-hint">tap to reveal</span>
                </motion.div>
              ) : (
                <motion.div key="b" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rv-face">
                  <p className="rv-a">{card.back}</p>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.button>

          {flipped && (
            <motion.div className="rv-grades" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
              <button onClick={() => grade(2)} className="rv-g again"><RotateCcw className="size-3.5" /> Again</button>
              <button onClick={() => grade(4)} className="rv-g good">Good</button>
              <button onClick={() => grade(5)} className="rv-g easy"><Check className="size-3.5" /> Easy</button>
            </motion.div>
          )}
        </div>
      )}

      {finished && cards.length > 0 && (
        <Standby sight="orbits" title={`${doneCount} card${doneCount === 1 ? "" : "s"} done`} actions={<button onClick={load} className="act">Check for more</button>}>They come back when they are due.</Standby>
      )}
    </div>
  );
}
