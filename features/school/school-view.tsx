"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { LESSONS, lessonAt, minutesOf, UNITS } from "@/core/school/course";
import { TERMS } from "@/core/school/glossary";
import type { Eye } from "@/core/school/blind";
import type { Held } from "@/core/school/memory";
import type { Progressed } from "@/core/school/store";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { BenchFor, TOOLS } from "./benches";
import { BlindChart } from "./blind";
import { Globe, SAYS, stateOf } from "./globe";
import { Practice } from "./practice";
import { Reader } from "./reader";
import "./school.css";

const TABS = [["course", "Course"], ["blind", "Blind charts"], ["practice", "Practice money"], ["tools", "Calculators"], ["words", "Words"]] as const;
type Tab = (typeof TABS)[number][0];

const until = (iso: string) => { const d = Math.max(1, Math.ceil((Date.parse(iso) - Date.now()) / 86_400_000)); return d === 1 ? "tomorrow" : `in ${d} days`; };

/** Back and forward work: every lesson and every tab is an address. */
const visit = (q: string) => { window.history.pushState(null, "", `/learn${q ? `?${q}` : ""}`); };

export function SchoolView() {
  const at = useSearchParams(), lesson = at.get("l"), asked = at.get("tab");
  const tab: Tab = TABS.some(([t]) => t === asked) ? (asked as Tab) : "course";
  const f = useFeed<Progressed>("/api/school");
  const [mine, setMine] = useState<Progressed | null>(null), [eye, setEye] = useState<Eye | null | undefined>(undefined);
  const p = mine ?? f.data;
  const held = useMemo(() => new Map<string, Held>(p?.held.map((h) => [h.lesson, h]) ?? []), [p]);
  const reading = lesson && lessonAt(lesson) ? lesson : null;
  const saved = useCallback((x: Progressed) => { setMine(x); notifyDataChanged("school"); }, []);
  const open = useCallback((id: string) => visit(`l=${id}`), []);
  useEffect(() => { if (reading) document.querySelector("main")?.scrollTo({ top: 0 }); }, [reading]);

  const next = p?.next ? lessonAt(p.next) : undefined;
  const learned = p?.learned ?? 0, due = p?.due.length ?? 0;
  const title = reading ? lessonAt(reading)!.title : !p ? (f.failed ? "Your progress couldn't be read" : "Opening the course") : learned === 0 ? "Forty lessons, from nothing" : learned === LESSONS.length ? "All of it, for now" : `${learned} of ${LESSONS.length} learned`;

  return (
    <div className="pg ms">
      <PageHead title={title} facts={reading ? [] : [p && (due ? `${due} slipping` : learned ? "nothing slipping" : "two minutes each"), p && p.days > 1 && `${p.days} days running`, p?.eye && `eye: right ${p.eye.right} of ${p.eye.n}`, "for learning, not advice"]}>
        {!reading && <div className="pick" role="group" aria-label="Part of the school">{TABS.map(([t, l]) => <button key={t} aria-pressed={tab === t} onClick={() => visit(t === "course" ? "" : `tab=${t}`)}>{l}</button>)}</div>}
      </PageHead>

      {reading ? <Reader key={reading} id={reading} held={held} next={p?.next ?? null} go={open} back={() => visit("")} saved={saved} />
        : tab === "blind" ? <BlindChart eye={eye === undefined ? p?.eye ?? null : eye} saved={setEye} />
          : tab === "practice" ? <Practice start={at.get("s")} />
            : tab === "tools" ? <Tools which={at.get("b")} />
              : tab === "words" ? <Words open={open} />
                : <Course held={held} p={p} next={next?.id ?? null} open={open} />}
    </div>
  );
}

function Course({ held, p, next, open }: { held: Map<string, Held>; p: Progressed | null; next: string | null; open: (id: string) => void }) {
  const l = next ? lessonAt(next) : undefined, slipping = !!l && held.has(l.id);
  const [unit, setUnit] = useState<string | null>(null), [look, setLook] = useState<string | null>(null);
  const shown = unit ?? l?.unit ?? "ground";
  return (
    <div className="ms-course">
      <Box className="ms-sky">
        <Globe held={held} next={next} learned={p?.learned ?? 0} focus={look} open={open} />
        {l && <button className="ms-next" onClick={() => open(l.id)}><span>{slipping ? "Look at this again" : held.size ? "Next" : "Start here"}</span><b>{l.title}</b><span>{minutesOf(l)} min <ArrowRight aria-hidden /></span></button>}
      </Box>
      <div className="ms-units">
        {UNITS.map((u) => {
          const list = LESSONS.filter((x) => x.unit === u.id), done = list.filter((x) => held.get(x.id)?.passed).length, on = shown === u.id;
          return (
            <section key={u.id} className={on ? "on" : ""}>
              <h2><button aria-expanded={on} onClick={() => { setUnit(on ? "" : u.id); setLook(on ? null : list[Math.floor(list.length / 2)].id); }}>
                <b>{u.title}</b><span>{u.about}</span><i aria-label={`${done} of ${list.length} learned`}>{list.map((x) => <u key={x.id} style={{ opacity: held.get(x.id)?.passed ? 0.35 + 0.65 * held.get(x.id)!.held : undefined }} className={held.get(x.id)?.passed ? "lit" : ""} />)}</i>
              </button></h2>
              {on && <ol>{list.map((x) => { const s = stateOf(x.id, held, next); return <li key={x.id}><button className={s} onClick={() => open(x.id)} onPointerEnter={() => setLook(x.id)}><b>{x.title}</b><span>{SAYS[s]}{s === "held" ? `, back ${until(held.get(x.id)!.due)}` : ""}</span></button></li>; })}</ol>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function Tools({ which }: { which: string | null }) {
  const t = TOOLS.find((x) => x.bench === which) ?? TOOLS[0];
  return (
    <div className="ms-tools">
      <nav aria-label="Calculators">{TOOLS.map((x) => <button key={x.bench} aria-current={x === t ? "true" : undefined} onClick={() => visit(`tab=tools&b=${x.bench}`)}>{x.name}</button>)}</nav>
      <Box title={t.name}><BenchFor key={t.bench} id={t.bench} /><p className="ms-note"><button className="ms-link" onClick={() => visit(`l=${t.lesson}`)}>Read the lesson behind it</button></p></Box>
    </div>
  );
}

function Words({ open }: { open: (id: string) => void }) {
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase(), hits = TERMS.filter((t) => !s || t.w.toLowerCase().includes(s) || t.m.toLowerCase().includes(s)).sort((a, b) => Number(b.w.toLowerCase().startsWith(s)) - Number(a.w.toLowerCase().startsWith(s)));
  return (
    <>
      <div className="ms-find"><Search aria-hidden /><input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Look up one of ${TERMS.length} words`} aria-label="Look up a word" /></div>
      <dl className="ms-words" aria-live="polite">
        {hits.map((t) => <div key={t.w}><dt>{t.w}</dt><dd>{t.m}{t.see && <button className="ms-link" onClick={() => open(t.see!)}>{lessonAt(t.see)!.title}</button>}</dd></div>)}
      </dl>
      {!hits.length && <p className="ms-note">Not in here. <a className="ms-link" href={`/chat?ask=${encodeURIComponent(`In Indian markets, what does "${q.trim()}" mean?`)}`}>Ask SAGE what it means</a></p>}
    </>
  );
}
