"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, ChevronLeft, FilePlus2, Layers, Play, Plus, Search, Shuffle, Trash2, X } from "lucide-react";
import { Scenery } from "@/components/kit";
import { Lines } from "@/components/skeleton";
import { answered, find, GRADES, ideaBy, IDEAS, levelOf, ofTheDay, PATHS, placeOf, round, SUBJECTS, subjects, type Idea, type Question, type States, type Subject } from "@/core/ideas";
import { notifyDataChanged, useLive } from "@/lib/live";
import { readJson } from "@/lib/share";
import { toast } from "@/lib/toast";
import { Drawing } from "./drawing";
import "@/components/page.css";
import "@/components/kit.css";
import "./ideas.css";

const tell = <T,>(b: object): Promise<{ ok: boolean; data?: T; error?: string }> =>
  fetch("/api/ideas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json()).catch(() => ({ ok: false, error: navigator.onLine ? "Nothing answered. Try it once more." : "That needs a connection." }));
const SAYS = { new: "Not read yet", read: "Started", known: "Known" } as const;
const MINE = "mine";
const SHOW = { all: "All of them", new: "Not read yet", read: "Started", known: "Known", disputed: "Disputed" } as const;
type Show = keyof typeof SHOW;
/** Where you were in the list, so coming back from an idea doesn't start you at the top. */
const left: { d: Subject | typeof MINE | ""; q: string; show: Show; top: number; page: number } = { d: "", q: "", show: "all", top: 0, page: 0 };

export function IdeasView() {
  const q = useSearchParams(), id = q.get("i"), go = q.get("practise");
  const [states, setStates] = useState<States | null>(null), [own, setOwn] = useState<Idea[]>([]), [bad, setBad] = useState("");
  const load = useCallback(async () => { const j = await readJson("/api/ideas").catch(() => null); if (j?.ok) { setStates(j.data.states); setOwn(j.data.own); setBad(""); } else { setBad(j?.error ?? "What you have read could not be loaded. The ideas are all here."); setStates((s) => s ?? {}); } }, []);
  useLive(load, { everyMs: 300_000, scopes: ["ideas"] });
  const all = useMemo(() => [...own, ...IDEAS], [own]);
  const shared = { states, setStates, own, setOwn, all };
  const idea = id ? ideaBy(id, own) : undefined;
  if (go !== null) return <Practice key={go} of={go} {...shared} />;
  if (id && (idea || states)) return idea ? <One key={id} idea={idea} {...shared} /> : <div className="k-page"><section className="k-card id-lost"><h1>That idea is not here</h1><p className="k-note">It may have been removed.</p><Link className="act go" href="/ideas">All the ideas</Link></section></div>;
  return <Library {...shared} bad={bad} />;
}
interface Shared { states: States | null; setStates: (f: (s: States | null) => States | null) => void; own: Idea[]; setOwn: (f: (o: Idea[]) => Idea[]) => void; all: Idea[] }

/* ── everything ─────────────────────────────────────────────────────────── */

function Library({ states, own, setOwn, all, bad }: Shared & { bad: string }) {
  const [d, setD] = useState(left.d), [q, setQ] = useState(left.q), [show, setShow] = useState(left.show), box = useRef<HTMLDivElement>(null), to = useRouter(), want = useDeferredValue(q);
  const s = states ?? {}, today = states ? ofTheDay(s) : null, known = all.filter((i) => levelOf(s[i.id]) === "known").length, read = all.filter((i) => s[i.id]?.read).length;
  useEffect(() => { Object.assign(left, { d, q, show }); }, [d, q, show]);
  useEffect(() => {
    const scroller = document.querySelector("main") ?? document.documentElement, { top, page } = left;
    const f = requestAnimationFrame(() => { if (box.current) box.current.scrollTop = top; if (page) scroller.scrollTop = page; });
    return () => cancelAnimationFrame(f);
  }, []);
  const mark = () => { left.top = box.current?.scrollTop ?? 0; left.page = (document.querySelector("main") ?? document.documentElement).scrollTop; };
  const fits = (i: Idea) => show === "all" || (show === "disputed" ? i.ev.grade === "disputed" : levelOf(s[i.id]) === show);
  const list = find(want, d === MINE ? own : d ? all.filter((i) => i.d === d) : all).filter(fits);
  // A search is in order of fit. Everything at once is easier to walk through by subject.
  const groups = !d && !want.trim() ? subjects.map((x) => ({ x, of: list.filter((i) => i.d === x) })).filter((g) => g.of.length) : null;
  const rows = (of: Idea[]) => <ul>{of.map((i) => { const l = levelOf(s[i.id]); return <li key={i.id}><Link href={placeOf(i.id)} prefetch={false} onClick={mark}><span className="lv" data-l={l} role="img" aria-label={SAYS[l]}>{l === "known" && <Check aria-hidden />}</span><b>{i.name}</b><span>{i.gist}</span></Link></li>; })}</ul>;
  return (
    <div className="k-page id">
      <Scenery plate="night">
        <div><h1 className="k-h1">Learning</h1><p className="k-sub">{IDEAS.length} ideas worth having in your head. {read ? `You have read ${read}${known ? ` and know ${known}` : ""}.` : "Start with today's."}</p></div>
        <div className="id-today">{today ? <>
          <h2>Today: {today.name}</h2><p>{today.gist}</p>
          <div className="id-acts"><Link className="act go" href={placeOf(today.id)}>Read it <ArrowRight aria-hidden /></Link><Link className="act" href="/ideas?practise"><Play aria-hidden /> Practise</Link></div>
        </> : <Lines n={3} label="Today's idea" />}</div>
      </Scenery>
      {bad && <p className="k-err" role="alert">{bad}</p>}
      <div className="id-slab">
        <section className="id-paths" aria-labelledby="id-paths"><h2 id="id-paths">Short paths</h2><ul>{PATHS.map((p) => {
          const done = p.ids.filter((x) => s[x]?.read).length, next = p.ids.find((x) => !s[x]?.read) ?? p.ids[0];
          return <li key={p.id}><Link href={`${placeOf(next)}&path=${p.id}`}><b>{p.name}</b><span>{p.says}</span><small>{done === p.ids.length ? "All read" : `${done} of ${p.ids.length} read`}</small><span className="k-bar"><i style={{ width: `${(done / p.ids.length) * 100}%` }} /></span></Link></li>;
        })}</ul></section>
        <nav className="id-subjects" aria-label="Subjects">
          <button aria-pressed={!d} onClick={() => setD("")}><b>Everything</b><small>{all.length}</small></button>
          {subjects.map((x) => { const of = all.filter((i) => i.d === x), r = of.filter((i) => levelOf(s[i.id]) !== "new").length; return <button key={x} aria-pressed={d === x} onClick={() => setD(x)}><b>{SUBJECTS[x].name}</b><small>{r ? <><span className="sr-only">{r} read, of </span><span aria-hidden>{r}/</span></> : null}{of.length}</small></button>; })}
          {own.length > 0 && <button aria-pressed={d === MINE} onClick={() => setD(MINE)}><b>Added by you</b><small>{own.length}</small></button>}
        </nav>
        <section className="id-list" aria-labelledby="id-list">
          <header><h2 id="id-list">{d === MINE ? "Added by you" : d ? SUBJECTS[d].name : "Every idea"}</h2><label className="id-find"><Search aria-hidden /><input className="fld" type="search" placeholder="Find an idea" aria-label="Find an idea" value={q} onChange={(e) => setQ(e.target.value)} /></label>
            <select className="fld id-show" aria-label="Which to show" value={show} onChange={(e) => setShow(e.target.value as Show)}>{(Object.keys(SHOW) as Show[]).map((k) => <option key={k} value={k}>{SHOW[k]}</option>)}</select>
            <button className="act" disabled={!list.length} onClick={() => to.push(placeOf(list[Math.floor(Math.random() * list.length)].id))}><Shuffle aria-hidden /> Any one</button>{d && d !== MINE && <Link className="act" href={`/ideas?practise=${d}`}><Play aria-hidden /> Practise these</Link>}</header>
          {d && d !== MINE && <p className="k-note">{SUBJECTS[d].says}.</p>}
          {list.length ? <div ref={box} className="id-all" key={`${d}${show}`} tabIndex={0} role="group" aria-labelledby="id-list">{groups ? groups.map((g) => <section key={g.x} aria-label={SUBJECTS[g.x].name}><h3>{SUBJECTS[g.x].name} <small>{g.of.length}</small></h3>{rows(g.of)}</section>) : rows(list)}</div>
            : <p className="k-note id-none">{want.trim() ? <>Nothing here matches &ldquo;{want}&rdquo;{show === "all" ? ". You can have it written below." : ` among ${SHOW[show].toLowerCase()}.`}</> : "None yet."}</p>}
        </section>
        <Ask all={all} />
        <Add key={list.length || show !== "all" ? "" : want} start={list.length || show !== "all" ? "" : want} setOwn={setOwn} />
      </div>
    </div>
  );
}

interface Said { core: string; picks: { id: string; why: string; act: string }[] }
/** Say what you are facing and get the ideas that bear on it. */
function Ask({ all }: { all: Idea[] }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [bad, setBad] = useState(""), [said, setSaid] = useState<Said | null>(null);
  const go = async (e: FormEvent) => { e.preventDefault(); if (text.trim().length < 10) return setBad("Say a little more about it."); setBusy(true); setBad(""); const r = await tell<Said>({ op: "apply", text }); setBusy(false); if (r.ok && r.data) setSaid(r.data); else setBad(r.error ?? "Nothing answered."); };
  return (
    <section className="id-ask" aria-labelledby="id-ask">
      <h2 id="id-ask">Use them on something real</h2>
      <form onSubmit={go}><label htmlFor="id-what" className="k-note">What are you trying to decide or sort out?</label>
        <textarea id="id-what" className="fld" rows={4} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} placeholder="I have an internship offer that starts during my exams…" />
        <div className="id-acts"><button className="act go" disabled={busy}>{busy ? "Thinking it through" : "Which ideas apply?"}</button></div>
        {bad && <p className="k-err" role="alert">{bad}</p>}</form>
      <div aria-live="polite">{said && <div className="id-said-to"><p>{said.core}</p><ul>{said.picks.map((p) => { const i = all.find((x) => x.id === p.id); return i && <li key={p.id}><h3><Link href={placeOf(p.id)}>{i.name}</Link></h3><p>{p.why}</p><p><b>This week:</b> {p.act}</p></li>; })}</ul><p className="k-note">Written by Gemini from what you typed. It knows nothing else about it.</p></div>}</div>
    </section>
  );
}

function Add({ start, setOwn }: { start: string; setOwn: Shared["setOwn"] }) {
  const to = useRouter(), [name, setName] = useState(start), [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (name.trim().length < 2) return setBad("Which idea?"); setBusy(true); setBad("");
    const r = await tell<{ id: string; own?: Idea; had?: boolean }>({ op: "add", name }); setBusy(false);
    if (!r.ok || !r.data) return setBad(r.error ?? "Nothing answered.");
    if (r.data.own) { const made = r.data.own; setOwn((o) => [...o, made]); } else toast("It was already here", "Opening it."); to.push(placeOf(r.data.id));
  };
  return (
    <section className="id-add" aria-labelledby="id-add"><h2 id="id-add">Missing one?</h2>
      <form onSubmit={go}><label htmlFor="id-name" className="k-note">Name any concept. Gemini writes it up the same way, and it joins your practice.</label>
        <input id="id-name" className="fld" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nash equilibrium" />
        <div className="id-acts"><button className="act go" disabled={busy}>{busy ? "Writing it" : <><Plus aria-hidden /> Write it up</>}</button></div>{bad && <p className="k-err" role="alert">{bad}</p>}</form>
    </section>
  );
}

/* ── one idea ───────────────────────────────────────────────────────────── */

function One({ idea: i, states, setStates, setOwn, all }: Shared & { idea: Idea }) {
  const to = useRouter(), along = useSearchParams().get("path"), path = PATHS.find((p) => p.id === along), s = states?.[i.id], sent = useRef(false), [busy, setBusy] = useState(""), [bad, setBad] = useState(""), [sure, setSure] = useState(false);
  const own = i.ev.grade === "unchecked", at = path ? path.ids.indexOf(i.id) : -1, next = path && at >= 0 ? path.ids[at + 1] : undefined;
  useEffect(() => { if (sent.current || !states || states[i.id]?.read) return; sent.current = true; setStates((x) => ({ ...x, [i.id]: { ...(x?.[i.id] ?? { right: 0 }), read: new Date().toISOString() } })); void tell({ op: "read", id: i.id }); }, [states, i.id, setStates]);
  useEffect(() => { scrollTo({ top: 0 }); }, []);
  const make = async (op: "cards" | "note") => {
    setBusy(op); setBad(""); const r = await tell<{ id?: string }>({ op, id: i.id }); setBusy("");
    if (!r.ok) return setBad(r.error ?? "Nothing answered.");
    if (op === "note") { const n = r.data!.id!; setStates((x) => ({ ...x, [i.id]: { ...(x?.[i.id] ?? { right: 0 }), note: n } })); notifyDataChanged("notes"); return to.push(`/board?n=${n}`); }
    setStates((x) => ({ ...x, [i.id]: { ...(x?.[i.id] ?? { right: 0 }), card: true } })); notifyDataChanged("review"); toast("Two cards made", "They are waiting in Review.");
  };
  const drop = async () => { if (!sure) return setSure(true); const r = await tell({ op: "drop", id: i.id }); if (!r.ok) return setBad(r.error ?? "It was not removed."); setOwn((o) => o.filter((x) => x.id !== i.id)); to.push("/ideas"); };
  const rel = i.rel.map((r) => ideaBy(r)).filter((r): r is Idea => !!r), g = GRADES[i.ev.grade], lv = levelOf(s), more = rel.length ? rel : all.filter((x) => x.d === i.d && x.id !== i.id).slice(0, 3);
  return (
    <div className="k-page id">
      <article className="id-slab id-one">
        <div className="id-top"><Link className="act" href="/ideas"><ChevronLeft aria-hidden /> All ideas</Link>{path && <ol aria-label={path.name}>{path.ids.map((x, n) => <li key={x}><Link href={`${placeOf(x)}&path=${path.id}`} aria-current={x === i.id ? "step" : undefined} aria-label={`${n + 1}. ${ideaBy(x)!.name}`} title={ideaBy(x)!.name} data-done={!!states?.[x]?.read || undefined} /></li>)}</ol>}{path && <span className="k-note">{path.name}, {at + 1} of {path.ids.length}</span>}</div>
        <header><h1>{i.name}</h1><p>{i.gist}</p></header>
        <div className="id-body">
          <p>{i.how}</p>
          <section><h2>For example</h2><p>{i.eg}</p></section>
          <section><h2>Use it</h2><p>{i.use}</p></section>
          <section><h2>Where it misleads</h2><p>{i.trap}</p></section>
          <section className="id-ev" data-g={i.ev.grade}><h2>{g.name}</h2><p>{i.ev.note ?? g.says}{i.ev.note && own ? ` ${g.says}` : ""}{i.ev.doi && <> <a href={`https://doi.org/${i.ev.doi}`} target="_blank" rel="noreferrer">{i.ev.ref}</a></>}</p></section>
        </div>
        <aside>
          {i.fig && <Drawing of={i.fig} />}
          <section className="id-try"><h2>{lv === "known" ? "You know this one" : "Make it stick"}</h2><p className="k-note">{lv === "known" ? "It comes back in practice every couple of weeks." : s?.right ? "Right once. Get it right on another day and it counts as known." : "Put a name to it in practice on two different days and it counts as known."}</p>
            <div className="id-acts"><Link className="act go" href="/ideas?practise"><Play aria-hidden /> Practise</Link>
              <button className="act" disabled={!!busy || s?.card} onClick={() => void make("cards")}>{s?.card ? <><Check aria-hidden /> Cards made</> : <><Layers aria-hidden /> Make study cards</>}</button>
              <button className="act" disabled={!!busy} onClick={() => void make("note")}><FilePlus2 aria-hidden /> {s?.note ? "Open my note" : "Keep as a note"}</button>
              {own && <button className="act" onClick={() => void drop()} onBlur={() => setSure(false)}><Trash2 aria-hidden /> {sure ? "Really remove it?" : "Remove"}</button>}</div>
            {bad && <p className="k-err" role="alert">{bad}</p>}</section>
          <section className="id-rel"><h2>{rel.length ? "Goes with" : `More in ${SUBJECTS[i.d].name.toLowerCase()}`}</h2><ul>{more.map((r) => <li key={r.id}><Link href={placeOf(r.id)}><b>{r.name}</b><span>{r.gist}</span></Link></li>)}</ul></section>
        </aside>
        {path && <footer>{next ? <Link className="act go" href={`${placeOf(next)}&path=${path.id}`}>Next: {ideaBy(next)!.name} <ArrowRight aria-hidden /></Link> : <Link className="act go" href={`/ideas?practise=${path.id}`}><Play aria-hidden /> That is the last one. Practise all {path.ids.length}</Link>}</footer>}
      </article>
    </div>
  );
}

/* ── practice ───────────────────────────────────────────────────────────── */

function Practice({ of, states, setStates, all }: Shared & { of: string }) {
  const [qs, setQs] = useState<Question[] | null>(null), [n, setN] = useState(0), [pick, setPick] = useState<string | null>(null), [right, setRight] = useState<boolean[]>([]), [bad, setBad] = useState(""), nextRef = useRef<HTMLButtonElement>(null);
  const path = PATHS.find((p) => p.id === of), sub = subjects.find((x) => x === of);
  const deal = useCallback((s: States) => { setQs(round(s, String(Math.random()), path ? path.ids.length : 6, path ? path.ids.map((x) => ideaBy(x)!) : sub ? all.filter((i) => i.d === sub) : all)); setN(0); setPick(null); setRight([]); }, [all, path, sub]);
  // Dealt once. What you answer changes your progress, and that must not change the round.
  useEffect(() => { if (states && !qs) deal(states); }, [states, qs, deal]);
  const q = qs?.[n];
  const choose = useCallback((id: string) => {
    if (!q || pick) return; const ok = id === q.idea.id; setPick(id); setRight((r) => [...r, ok]);
    setStates((s) => ({ ...s, [q.idea.id]: answered(s?.[q.idea.id], ok) }));
    void tell({ op: "answer", id: q.idea.id, right: ok }).then((r) => { if (!r.ok) setBad(`That answer was not saved. ${r.error}`); });
  }, [q, pick, setStates]);
  const on = useCallback(() => { setPick(null); setN((x) => x + 1); }, []);
  useEffect(() => { if (pick) nextRef.current?.focus({ preventScroll: true }); }, [pick]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey || (e.target as HTMLElement).closest("input, textarea, [contenteditable]")) return; const k = Number(e.key); if (q && !pick && k >= 1 && k <= q.options.length) { e.preventDefault(); choose(q.options[k - 1].id); } };
    addEventListener("keydown", key); return () => removeEventListener("keydown", key);
  }, [q, pick, choose]);
  const good = right.filter(Boolean).length, name = path?.name ?? (sub ? SUBJECTS[sub].name : "Practice");
  return (
    <div className="k-page id">
      <section className="id-slab id-quiz">
        <div className="id-top"><Link className="act" href="/ideas"><ChevronLeft aria-hidden /> All ideas</Link>{qs && <ol aria-label="This round">{qs.map((x, k) => <li key={x.idea.id}><i data-r={k < right.length ? (right[k] ? "yes" : "no") : undefined} role="img" aria-label={`${k + 1}: ${k < right.length ? (right[k] ? "right" : "wrong") : "to come"}`} /></li>)}</ol>}<span className="k-note">{name}</span></div>
        {!qs ? <div className="id-q"><Lines n={4} label="Getting a round ready" /></div> : q ? <div className="id-q">
          <h1>Which idea explains this?</h1><p className="id-story">{q.idea.ask}</p>
          <ol className="id-opts">{q.options.map((o, k) => { const state = pick ? (o.id === q.idea.id ? "yes" : o.id === pick ? "no" : "off") : undefined; return <li key={o.id}><button data-r={state} aria-disabled={!!pick} onClick={() => choose(o.id)}><kbd aria-hidden>{k + 1}</kbd><span><b>{o.name}</b>{pick && <small>{o.gist}</small>}</span>{state === "yes" && <Check aria-label="The answer" />}{state === "no" && <X aria-label="Your pick" />}</button></li>; })}</ol>
          <div className="id-after" aria-live="polite">{pick && <><p>{pick === q.idea.id ? "Right." : `It was ${q.idea.name}.`} {q.idea.use}</p><div className="id-acts"><button ref={nextRef} className="act go" onClick={on}>{n + 1 < qs.length ? "Next" : "See how it went"} <ArrowRight aria-hidden /></button><Link className="act" href={placeOf(q.idea.id)}>Read about it</Link></div></>}</div>
        </div> : <div className="id-q">
          <h1>{good} of {qs.length} right</h1><p className="k-note">{good === qs.length ? "All of them. They come back another day, to see if they stuck." : "The ones you missed come back first next time."}</p>
          <ul className="id-done">{qs.map((x, k) => <li key={x.idea.id}><Link href={placeOf(x.idea.id)}>{right[k] ? <Check aria-label="Right" /> : <X aria-label="Wrong" />}<b>{x.idea.name}</b><span>{x.idea.gist}</span></Link></li>)}</ul>
          <div className="id-acts"><button className="act go" onClick={() => deal(states ?? {})}><Play aria-hidden /> Another round</button><Link className="act" href="/ideas">Back to the ideas</Link></div>
        </div>}
        {bad && <p className="k-err id-bad" role="alert">{bad}</p>}
      </section>
    </div>
  );
}
