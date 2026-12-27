"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { Box } from "@/components/page";
import { dealt, LESSONS, lessonAt, minutesOf, UNITS } from "@/core/school/course";
import type { Held } from "@/core/school/memory";
import { sound } from "@/lib/sound";
import { BenchFor } from "./benches";
import { SAYS, stateOf } from "./globe";
import { ask } from "@/lib/ask";
import type { Progressed } from "@/core/school/store";

/** Read it, turn it, prove it. */
export function Reader({ id, held, next, go, back, saved }: { id: string; held: Map<string, Held>; next: string | null; go: (id: string) => void; back: () => void; saved: (p: Progressed) => void }) {
  const l = lessonAt(id)!;
  // Shuffled in the browser only: the server's clock would deal a different hand.
  const [seed, setSeed] = useState<number | null>(null);
  useEffect(() => setSeed(Math.floor(Date.now() / 1000)), []);
  const [picks, setPicks] = useState<Record<number, number>>({});
  const [after, setAfter] = useState<{ next: string | null; due: string | null; failed: boolean } | null>(null);
  const qs = useMemo(() => (seed === null ? [] : l.ask.map((q) => ({ ...q, of: dealt(q, seed) }))), [l, seed]);
  const done = qs.length > 0 && Object.keys(picks).length === qs.length, right = qs.filter((q, i) => picks[i] !== undefined && q.of[picks[i]].ok).length;
  const h = held.get(id), i = LESSONS.findIndex((x) => x.id === id), prev = LESSONS[i - 1], following = LESSONS[i + 1];

  const pick = (q: number, o: number) => {
    if (picks[q] !== undefined) return;
    const now = { ...picks, [q]: o };
    setPicks(now); if (qs[q].of[o].ok) sound.chime(); else sound.error();
    if (Object.keys(now).length === qs.length) {
      const score = qs.filter((x, k) => x.of[now[k]].ok).length;
      ask<Progressed>("/api/school", { action: "check", lesson: id, right: score }).then(
        (p) => { saved(p); setAfter({ next: p.next, due: p.held.find((x) => x.lesson === id)?.due ?? null, failed: false }); },
        () => setAfter({ next: null, due: null, failed: true }),
      );
    }
  };
  const days = after?.due ? Math.max(1, Math.round((Date.parse(after.due) - Date.now()) / 86_400_000)) : null;

  return (
    <article className="ms-read">
      <nav className="ms-nav" aria-label="Lessons">
        <button className="act" onClick={back}><ArrowLeft aria-hidden /> The course</button>
        <span>{UNITS.find((u) => u.id === l.unit)?.title}, {minutesOf(l)} minutes. {h ? SAYS[stateOf(id, held, next)] : l.after.length ? `Leans on ${l.after.map((a) => lessonAt(a)!.title.toLowerCase()).join(" and ")}` : "Starts from nothing"}.</span>
        <span className="ms-steps">
          <button className="act icon" disabled={!prev} onClick={() => prev && go(prev.id)} aria-label={prev ? `Back to ${prev.title}` : "This is the first"}><ArrowLeft aria-hidden /></button>
          <button className="act icon" disabled={!following} onClick={() => following && go(following.id)} aria-label={following ? `On to ${following.title}` : "This is the last"}><ArrowRight aria-hidden /></button>
        </span>
      </nav>
      <div className={l.bench ? "ms-two" : "ms-one"}>
        <Box className="ms-say">{l.say.map((p) => <p key={p}>{p}</p>)}</Box>
        {l.bench && <Box title="Try it" className="ms-try"><p className="ms-turn">{l.turn}</p><BenchFor id={l.bench} /></Box>}
      </div>
      <Box title="Three questions" n={done ? `${right} of ${qs.length}` : "two right and it's yours"} className="ms-ask">
        {qs.map((q, k) => (
          <fieldset key={q.q} disabled={picks[k] !== undefined}>
            <legend>{q.q}</legend>
            <div>{q.of.map((o, j) => {
              const told = picks[k] !== undefined, mine = picks[k] === j;
              return <button key={o.text} className={told ? (o.ok ? "yes" : mine ? "no" : "") : ""} aria-pressed={mine} onClick={() => pick(k, j)}>{told && (o.ok ? <Check aria-label="Right" /> : mine ? <X aria-label="Your answer, wrong" /> : null)}{o.text}</button>;
            })}</div>
            {picks[k] !== undefined && <p role="status">{q.why}</p>}
          </fieldset>
        ))}
        {done && (
          <div className="ms-end" role="status">
            <p>{after?.failed ? "That score wasn't saved. The connection dropped." : right * 3 >= qs.length * 2 ? `Learned. ${days ? `It comes back in ${days} day${days === 1 ? "" : "s"}, before you've forgotten it.` : ""}` : "Not yet. It comes back tomorrow, and the answers above will help."}</p>
            {after?.next && after.next !== id && <button className="act go" onClick={() => go(after.next!)}>{lessonAt(after.next)?.title} <ArrowRight aria-hidden /></button>}
            <button className="act" onClick={back}>See the course</button>
          </div>
        )}
      </Box>
    </article>
  );
}
