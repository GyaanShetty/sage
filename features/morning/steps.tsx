"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Droplet, ExternalLink, Sparkles } from "lucide-react";
import { Bar, Shot } from "@/components/kit";
import { Lines } from "@/components/skeleton";
import type { DayPlan } from "@/core/day/plan-read";
import type { Life } from "@/core/life";
import { ASKS, moveStep, stepOf, type Put, type Run } from "@/core/morning";
import type { OpenTask } from "@/core/tasks/open";
import { PlanCard } from "@/features/ask/plan-card";
import { useHabits } from "@/features/habits/use-habits";
import { TZ } from "@/lib/config";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { readJson } from "@/lib/share";
import { sound } from "@/lib/sound";

const post = (url: string, body: object, method = "POST") => fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => null) as Promise<{ ok?: boolean; error?: string; data?: { id?: string } } | null>;

/** The three things, and whether each has been done since. */
export function useTop(run: Run, change: (b: object) => void) {
  const open = useFeed<OpenTask[]>("/api/task", { everyMs: 2 * 60_000, scopes: ["tasks"] }), [flip, setFlip] = useState<Record<string, boolean>>({});
  const top = run.top, live = useRef(top); live.current = top;
  const done = (t: Run["top"][number]) => !!t.task && (flip[t.task] ?? (!!open.data && !open.old && !open.data.some((o) => o.id === t.task)));
  return {
    top, done, open: open.data ?? [],
    set: (next: Run["top"]) => change({ top: next }),
    /** What was typed and is not a task yet becomes one. */
    make: async () => {
      if (!live.current.some((t) => !t.task)) return;
      const next = await Promise.all(live.current.map(async (t) => { if (t.task) return t; const r = await post("/api/task", { title: t.text, priority: 1 }); return r?.ok && r.data?.id ? { ...t, task: r.data.id } : t; }));
      change({ top: next }); notifyDataChanged("tasks");
    },
    tick: async (t: Run["top"][number]) => {
      if (!t.task) return;
      const to = !done(t); setFlip((f) => ({ ...f, [t.task!]: to })); if (to) sound.tick();
      const r = await post(`/api/task/${t.task}`, { status: to ? "done" : "todo" }, "PATCH");
      if (r?.ok) notifyDataChanged("tasks"); else setFlip((f) => ({ ...f, [t.task!]: !to }));
    },
  };
}
type TopState = ReturnType<typeof useTop>;

export function Top({ top: s }: { top: TopState }) {
  return <section><h2>Three that matter</h2>{s.top.length ? <ol className="mbp-three">{s.top.map((t, i) => <li key={`${i}${t.text}`} className={s.done(t) ? "done" : ""}><button onClick={() => void s.tick(t)} disabled={!t.task} aria-pressed={s.done(t)} aria-label={`${t.text}, ${s.done(t) ? "done" : "not done"}`}><i>{s.done(t) ? <Check aria-hidden /> : i + 1}</i><span>{t.text}</span></button></li>)}</ol> : <p className="k-note">Not chosen yet. They stay here all day once they are.</p>}</section>;
}

export function PlanStep({ life, top: s }: { life: Life | null; top: TopState }) {
  const [plan, setPlan] = useState<DayPlan | "busy" | null>(null), [err, setErr] = useState(""), [text, setText] = useState("");
  const slots = life?.slots ?? [], timed = slots.filter((x) => x.at !== "any time");
  const left = s.open.filter((o) => !s.top.some((t) => t.task === o.id)).sort((a, b) => (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9")).slice(0, 8), full = s.top.length >= 3;
  const fit = async () => { setPlan("busy"); setErr(""); const r = await post("/api/day/plan", {}); if (r?.ok) setPlan(r.data as unknown as DayPlan); else { setPlan(null); setErr("The day could not be planned. Try again."); } };
  return (
    <div className="mbp-plan">
      <section>
        <h3>If only three things got done</h3>
        <ol className="mbp-pick3">{s.top.map((t, i) => <li key={`${i}${t.text}`}><i>{i + 1}</i><span>{t.text}</span><button onClick={() => s.set(s.top.filter((_, j) => j !== i))} aria-label={`Leave out ${t.text}`}>Leave out</button></li>)}</ol>
        {!full && <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) { s.set([...s.top, { text: text.trim() }]); setText(""); } }}><input className="fld" value={text} onChange={(e) => setText(e.target.value)} placeholder={["The first one", "The second", "And the third"][s.top.length]} aria-label="One that matters" maxLength={200} /><button className="act" disabled={!text.trim()}>Add</button></form>}
        {!full && left.length > 0 && <><p className="k-note">Or from your list</p><div className="mbp-chips">{left.map((o) => <button key={o.id} onClick={() => { sound.tick(); s.set([...s.top, { text: o.title, task: o.id }]); }}>{o.title}</button>)}</div></>}
      </section>
      <section>
        <header><h3>What the day holds</h3>{!plan && <button className="act" onClick={() => void fit()}><Sparkles aria-hidden /> Plan my day</button>}</header>
        {plan === "busy" ? <p className="k-note" role="status"><i className="spin-b" /> Finding room for what is loose</p> : plan ? <PlanCard plan={plan} onDone={() => setPlan(null)} /> : !life ? <Lines n={4} label="Reading your day" /> : timed.length ? <ol className="mbp-day">{timed.map((x, i) => <li key={`${i}${x.text}`} className={x.past || x.done ? "done" : ""}><time>{x.at}</time><span>{x.text}</span></li>)}</ol> : <p className="k-note">Nothing has a time yet. The day is open.</p>}
        {life && life.late > 0 && <p className="k-note">{life.late} from before {life.late === 1 ? "is" : "are"} still open.</p>}
        {err && <p className="k-err" role="alert">{err}</p>}
      </section>
    </div>
  );
}

export interface Health { today: { sleepHours: number | null; waterMl: number | null } | null; goals: { sleepHours: number; waterMl: number } }
export function BodyStep({ health: h }: { health: Health | null }) {
  const habits = useHabits(), [err, setErr] = useState(""), [busy, setBusy] = useState(false), [slept, setSlept] = useState("");
  const say = async (url: string, body: object) => { setBusy(true); const r = await post(url, body); setBusy(false); setErr(r?.ok ? "" : r?.error ?? "That did not save. Try it again."); if (r?.ok) { sound.tick(); notifyDataChanged("health"); } return !!r?.ok; };
  const t = h?.today, hours = Number(slept.replace(",", "."));
  return (
    <div className="mbp-body">
      <section>
        <h3>Sleep</h3>
        {t?.sleepHours != null ? <><b className="k-big">{Math.round(t.sleepHours * 10) / 10}<i className="u">of {h!.goals.sleepHours} hours</i></b><Bar of={t.sleepHours / h!.goals.sleepHours} /></>
          : <form onSubmit={(e) => { e.preventDefault(); if (hours > 0 && hours <= 16) void say("/api/health", { sleepHours: hours }).then((ok) => ok && setSlept("")); }}><input className="fld" inputMode="decimal" value={slept} onChange={(e) => setSlept(e.target.value.replace(/[^\d.,]/g, "").slice(0, 4))} placeholder="Hours last night" aria-label="Hours slept last night" /><button className="act" disabled={busy || !(hours > 0 && hours <= 16)}>Save</button></form>}
      </section>
      <section>
        <h3>Water</h3>
        <b className="k-big">{((t?.waterMl ?? 0) / 1000).toFixed(2).replace(/\.?0+$/, "")}<i className="u">of {(h?.goals.waterMl ?? 2500) / 1000} l</i></b><Bar of={(t?.waterMl ?? 0) / (h?.goals.waterMl ?? 2500)} />
        <div className="mbp-chips">{[250, 500].map((ml) => <button key={ml} disabled={busy} onClick={() => void say("/api/health/water", { ml })}><Droplet aria-hidden /> {ml} ml</button>)}</div>
      </section>
      <section className="wide">
        <h3>Habits</h3>
        {!habits.list ? <p className="k-note">{habits.failed ? "They could not be read." : "Reading them"}</p> : habits.list.length ? <ul className="mbp-habits">{habits.list.map((x) => <li key={x.id}><button aria-pressed={x.today} onClick={() => habits.tick(x)}><i>{x.today && <Check aria-hidden />}</i><span>{x.name}</span><small>{x.streak > 0 ? `${x.streak} ${x.unit}${x.streak === 1 ? "" : "s"}` : ""}</small></button></li>)}</ul> : <p className="k-note">None yet. <Link href="/habits">Start one</Link></p>}
        {habits.error && <p className="k-err" role="alert">{habits.error}</p>}
      </section>
      <p className="k-note wide">Stiff? <Link href="/fitness">Ten minutes for the joints</Link> is on the fitness page.</p>
      {err && <p className="k-err wide" role="alert">{err}</p>}
    </div>
  );
}

const PAPERS = [["ft", "Financial Times"], ["mint", "Mint"], ["finexpress", "Financial Express"], ["coindesk", "CoinDesk"], ["mittr", "MIT Tech Review"], ["et", "Economic Times"]] as const;
interface Headline { source: string; title: string; link: string; published: number; image?: string }
interface Digest { gist: string; themes: string[]; mustRead: string; mustReadLink: string; skip: string }

export function Papers() {
  const [src, setSrc] = useState<string>("ft"), name = PAPERS.find(([id]) => id === src)![1];
  const [feed, setFeed] = useState<Record<string, Headline[]>>({}), [digest, setDigest] = useState<Record<string, Digest | null>>({}), [seen, setSeen] = useState<string[]>([]);
  const [open, setOpen] = useState<string | null>(null), [sums, setSums] = useState<Record<string, string | null>>({});
  useEffect(() => {
    let off = false;
    setSeen((s) => (s.includes(src) ? s : [...s, src])); setOpen(null);
    if (!feed[src]) void readJson(`/api/feeds?source=${src}`).catch(() => null).then((j) => { if (!off) setFeed((f) => ({ ...f, [src]: j?.data?.items ?? [] })); });
    // Apart from the headlines: it needs a model, and they should not wait for it.
    if (digest[src] === undefined) void readJson(`/api/feeds/digest?source=${src}`).catch(() => null).then((j) => { if (!off) setDigest((d) => ({ ...d, [src]: (j?.data as Digest | null) ?? null })); });
    return () => { off = true; };
  }, [src]); // eslint-disable-line react-hooks/exhaustive-deps -- each paper is asked once
  const read = async (h: Headline) => {
    if (open === h.link) { setOpen(null); return; }
    setOpen(h.link); if (sums[h.link]) return;
    setSums((s) => ({ ...s, [h.link]: null }));
    const j = await post("/api/article/summary", { title: h.title, link: h.link }) as { data?: { summary?: string } } | null;
    setSums((s) => ({ ...s, [h.link]: j?.data?.summary ?? "It could not be read for you. Open it instead." }));
  };
  const list = feed[src], d = digest[src];
  return (
    <>
      <div className="pick mbp-src" role="group" aria-label="Paper">{PAPERS.map(([id, n]) => <button key={id} aria-pressed={id === src} onClick={() => setSrc(id)}>{seen.includes(id) && id !== src && <Check aria-label="Seen" />}{n}</button>)}</div>
      {d !== null && <div className="mb-digest"><span className="mb-lab">What {name} is leading with</span>{d === undefined ? <p className="mb-digestwait">Reading the front page</p> : <><p className="mb-digestgist">{d.gist}</p>{d.themes.length > 0 && <div className="mb-digestthemes">{d.themes.map((t) => <span className="mb-theme" key={t}>{t}</span>)}</div>}<div className="mb-digestfoot"><a href={d.mustReadLink} target="_blank" rel="noreferrer" className="mb-digestpick"><ExternalLink className="size-3" /> {d.mustRead}</a>{d.skip && <span className="mb-digestskip">Skip: {d.skip}</span>}</div></>}</div>}
      {!list ? <Lines n={6} label="Fetching the front page" /> : !list.length ? <div className="mb-empty">{name} did not answer just now.</div> : (
        <div className="mbp-news">
          {list.map((h, i) => (
            <article key={h.link} className={[i === 0 && h.image ? "first" : "", open === h.link ? "open" : "", h.image ? "" : "bare"].filter(Boolean).join(" ")}>
              <button onClick={() => void read(h)} aria-expanded={open === h.link}>{h.image && <Shot src={h.image} from={name} />}<span><b>{h.title}</b><small>{h.published > 0 ? new Date(h.published).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: TZ }) : name}</small></span></button>
              {open === h.link && <div className="sum">{sums[h.link] ? <p>{sums[h.link]}</p> : <Lines label="Reading it for you" />}<a href={h.link} target="_blank" rel="noreferrer" className="act">Read all of it <ExternalLink aria-hidden /></a></div>}
            </article>
          ))}
        </div>
      )}
    </>
  );
}

export function WriteStep({ run, change }: { run: Run; change: (b: object) => void }) {
  const [words, setWords] = useState(() => ASKS.map((_, i) => run.words[i] ?? "")), timer = useRef<ReturnType<typeof setTimeout> | null>(null), live = useRef(words), dirty = useRef(false), put = useRef(change);
  live.current = words; put.current = change;
  const save = () => { if (timer.current) clearTimeout(timer.current); if (dirty.current) { dirty.current = false; put.current({ words: live.current }); } };
  useEffect(() => { window.addEventListener("pagehide", save); return () => { window.removeEventListener("pagehide", save); save(); }; }, []);  
  return (
    <div className="mbp-write">
      {ASKS.map((a, i) => <label key={a}><span>{a}</span><textarea className="fld" value={words[i]} rows={3} maxLength={4000} onBlur={save} onChange={(e) => { const v = e.target.value; setWords((w) => w.map((x, j) => (j === i ? v : x))); dirty.current = true; if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(save, 900); }} /></label>)}
      <p className="k-note">It goes into today&rsquo;s page when the morning is finished. [[Links]] and #tags work.</p>
    </div>
  );
}

export function Arrange({ setup, onSave, onClose }: { setup: Put[]; onSave: (s: Put[]) => Promise<boolean>; onClose: () => void }) {
  const [all, setAll] = useState(setup), [busy, setBusy] = useState(false), on = all.filter((p) => p.on);
  const set = (id: string, by: Partial<Put>) => setAll((a) => a.map((p) => (p.id === id ? { ...p, ...by } : p)));
  return (
    <section className="k-card mbp-arr" aria-label="Arrange the morning">
      <header className="mbp-h"><h2>Your morning</h2><span className="k-note">{on.reduce((n, p) => n + p.min, 0)} minutes</span><button className="act go" disabled={busy || !on.length} onClick={async () => { setBusy(true); const ok = await onSave(all); setBusy(false); if (ok) onClose(); }}>Save</button></header>
      <ol>{all.map((p, i) => { const s = stepOf(p.id); return (
        <li key={p.id} className={p.on ? "" : "off"}>
          <label><input type="checkbox" checked={p.on} onChange={(e) => set(p.id, { on: e.target.checked })} /><b>{s.name}</b><small>{s.say}</small></label>
          <label className="min"><input className="fld" type="number" min={1} max={120} value={p.min} onChange={(e) => set(p.id, { min: Math.max(1, Math.min(120, Math.round(Number(e.target.value)) || 1)) })} aria-label={`Minutes for ${s.name}`} /> min</label>
          <button className="act icon" disabled={!i} onClick={() => setAll(moveStep(all, p.id, -1))} aria-label={`${s.name} earlier`}><ArrowUp aria-hidden /></button><button className="act icon" disabled={i === all.length - 1} onClick={() => setAll(moveStep(all, p.id, 1))} aria-label={`${s.name} later`}><ArrowDown aria-hidden /></button>
        </li>
      ); })}</ol>
    </section>
  );
}
