"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BrainCircuit, Check, Copy, ExternalLink, Lock, Pause, Play, Plus, RotateCcw, Save, Search, Upload, X,
} from "lucide-react";
import { Scenery } from "@/components/kit";
import type { Plate } from "@/components/plates";
import { readStatement } from "@/core/code/statement";
import { asJson, CAN_CHECK, harness, readCases, readChecks, readInput, type Case, type Checked } from "@/core/code/cases";
import type { Solved } from "@/core/code/path";
import type { Attempt } from "@/core/coding/coach";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";
import "@/components/page.css";
import "./code-lab.css";
import { Editor, isLang, LANGS, Out, runCode, type LangKey, type RunResult } from "./editor";
import { dueOf, PathView } from "./path-view";
import { Scratch } from "./scratch";

/**
 * Solve the problem here, submit it there.
 *
 * Worth being straight about the boundary: SAGE cannot submit to LeetCode.
 * Submission needs your logged-in session cookie and a CSRF token, and
 * borrowing those would mean asking you to paste your credentials into a
 * third-party app — which is exactly the thing you should never do, and
 * against LeetCode's terms besides.
 *
 * What it can do is everything up to that point: the real statement, a proper
 * editor, running your code against the problem's own examples and any you add
 * on a sandboxed public runner, and a coach that refuses to hand you the answer unless you
 * explicitly ask for it. Then one button copies the solution for pasting.
 */

const LEVELS = [
  { key: "nudge", label: "Nudge", hint: "One question. No technique named." },
  { key: "approach", label: "Approach", hint: "The technique and why. Still no code." },
  { key: "review", label: "Review", hint: "What's wrong with what you wrote." },
  { key: "solution", label: "Solution", hint: "The full answer." },
] as const;
type Level = (typeof LEVELS)[number]["key"];

interface Problem {
  title: string; titleSlug: string; difficulty: string; statement: string;
  hints: string[]; topics: string[]; snippets: Record<string, string>; link: string;
}
/** A search hit — enough to choose between, not the whole problem. */
interface Found {
  title: string; titleSlug: string; difficulty: string;
  acRate: number; paidOnly: boolean; frontendId: string;
}

interface Coaching { response: string; code: string; complexity: string; level: Level }

/** The machine behind the title, by what the problem is about, so two problems in a row rarely look the same. */
const plateFor = (topics: string[]): Plate => { const t = topics.join(" ").toLowerCase(); return /math|dynamic|bit|number/.test(t) ? "gauges" : /graph|tree|search|union/.test(t) ? "console" : /string|stack|queue|design|linked/.test(t) ? "rig" : "office"; };
const TABS = ["Problem", "Coach", "Hints", "Attempts"] as const;
type View = "solve" | "path" | "scratch";

/** What is kept in this browser for one problem, so closing the page costs nothing. */
interface Kept { lang?: string; drafts?: Record<string, string>; mine?: Mine[]; sec?: number; help?: Level[] }
interface Mine { line: string; want: string }
const keyOf = (slug: string) => `sage:code:${slug}`;
const readKept = (slug: string): Kept => { try { return (JSON.parse(localStorage.getItem(keyOf(slug)) ?? "null") as Kept | null) ?? {}; } catch { return {}; } };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const WHEN = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
const show = (c: Case) => c.args.map((a) => (/^a\d$/.test(a.name) ? a.json : `${a.name} = ${a.json}`)).join(", ");

export function CodeLab({ slug, view = "solve" }: { slug?: string; view?: View }) {
  const solved = useFeed<Solved[]>("/api/code/solved", { scopes: ["code"] });
  // One problem's code must never be there when the next one opens.
  return <Lab key={slug ?? "today"} view={slug ? "solve" : view} solved={solved.data} failed={solved.failed && !solved.data} {...(slug ? { slug } : {})} />;
}

function Lab({ slug, view, solved, failed }: { slug?: string; view: View; solved: Solved[] | null; failed: boolean }) {
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  const [lang, setLang] = useState<LangKey>("python3");
  /**
   * One draft per language, rather than one shared string.
   *
   * The editor held a single `code` while `touched` was tracked per language,
   * so switching Python → Go seeded the Go snippet over your Python, and
   * switching back showed the Go code because Python counted as "touched".
   * Half an hour of work could vanish by changing the dropdown twice.
   */
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const code = drafts[lang] ?? "";
  const setCode = useCallback(
    (next: string) => setDrafts((d) => ({ ...d, [lang]: next })),
    [lang],
  );
  const [stdin, setStdin] = useState(""), [mine, setMine] = useState<Mine[]>([]), [checks, setChecks] = useState<{ cases: Case[]; out: (Checked | null)[]; ms: number } | null>(null);
  const [sec, setSec] = useState(0), [ticking, setTicking] = useState(false), [ready, setReady] = useState(false), [noted, setNoted] = useState<string | null>(null);
  const [tries, setTries] = useState<Attempt[] | null>(null);
  /** The last code that was kept because it was right, so pressing Run twice keeps it once. */
  const keptCode = useRef("");
  const [run, setRun] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false), [stage, setStage] = useState("Running");
  const [coaching, setCoaching] = useState<Coaching | null>(null);
  const [coachBusy, setCoachBusy] = useState<Level | null>(null);
  const [helpUsed, setHelpUsed] = useState<Level[]>([]);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Problem");
  const parts = useMemo(() => (problem ? readStatement(problem.statement) : []), [problem]);
  // ── the picker ──────────────────────────────────────────────────────────
  // Until now the lab only ever showed the daily challenge, which is a fine
  // default and a poor constraint: revision means solving the problem you are
  // stuck on, not the one the site chose this morning.
  const [picking, setPicking] = useState(false);
  const [query, setQuery] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [results, setResults] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchErr, setSearchErr] = useState<string | null>(null);

  /**
   * Search as he types, but not on every keystroke — a keystroke is not a
   * question, and LeetCode does not need to hear about each one.
   */
  useEffect(() => {
    if (!picking) return;
    if (!query.trim() && !difficulty) { setResults(null); return; }
    const t = setTimeout(async () => {
      setSearching(true);
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (difficulty) params.set("difficulty", difficulty);
      const j = await readJson(`/api/leetcode/search?${params}`).catch(() => null);
      setSearching(false);
      if (j?.ok) { setSearchErr(null); setResults(j.data.problems as Found[]); }
      else {
        // The detail is what LeetCode said. Ugly, and the only thing that makes
        // a schema change fixable by whoever reads it.
        setSearchErr([j?.error ?? "The search didn't come back.", j?.detail].filter(Boolean).join(" "));
        setResults([]);
      }
    }, 320);
    return () => clearTimeout(t);
  }, [query, difficulty, picking]);

  const open = (found: Found) => {
    if (found.paidOnly) return;
    setPicking(false);
    setResults(null);
    setQuery("");
    // Through the URL, so the problem he is on survives a refresh and can be
    // linked to from anywhere else in the app.
    router.push(`/code?slug=${encodeURIComponent(found.titleSlug)}`);
  };

  const load = useCallback(async () => {
    setLoadErr(null);
    const j = await fetch(`/api/leetcode/problem${slug ? `?slug=${slug}` : ""}`)
      .then((r) => r.json()).catch(() => null);
    if (!j?.ok) { setLoadErr(j?.error ?? "Couldn't load the problem."); return; }
    setProblem(j.data as Problem);
  }, [slug]);
  useEffect(() => { void load(); }, [load]);

  // What was left here last time, then starter code, never over a draft.
  useEffect(() => {
    if (!problem) return;
    const k = readKept(problem.titleSlug), last = (() => { try { return localStorage.getItem("sage:code:lang"); } catch { return null; } })();
    const l = isLang(k.lang) ? k.lang : isLang(last) ? last : "python3";
    setLang(l); setDrafts(k.drafts ?? {}); setMine(k.mine ?? []); setSec(k.sec ?? 0); setHelpUsed(k.help ?? []); setReady(true);
    void fetch(`/api/code/coach?slug=${problem.titleSlug}`).then((r) => r.json()).then((j) => setTries(j?.ok ? (j.data as Attempt[]) : []), () => setTries([]));
  }, [problem]);
  useEffect(() => {
    if (!problem || !ready) return;
    setDrafts((d) => (d[lang] !== undefined ? d : { ...d, [lang]: problem.snippets[lang] ?? "" }));
  }, [problem, lang, ready]);
  const kept = useRef<() => void>(() => {});
  kept.current = () => {
    if (!problem || !ready) return;
    // Only what differs from the starter: an untouched problem leaves nothing behind.
    const wrote = Object.fromEntries(Object.entries(drafts).filter(([l, c]) => c.trim() && c !== problem.snippets[l]));
    try {
      if (Object.keys(wrote).length || mine.length || sec) localStorage.setItem(keyOf(problem.titleSlug), JSON.stringify({ lang, drafts: wrote, mine, sec, help: helpUsed } satisfies Kept)); else localStorage.removeItem(keyOf(problem.titleSlug));
      localStorage.setItem("sage:code:lang", lang);
    } catch { /* A full or private browser: it is still on the screen. */ }
  };
  useEffect(() => { const t = setTimeout(() => kept.current(), 500); return () => clearTimeout(t); }, [drafts, mine, lang, helpUsed, ready]);
  useEffect(() => { const f = () => kept.current(); window.addEventListener("pagehide", f); return () => { window.removeEventListener("pagehide", f); f(); }; }, []);
  // The clock starts at the first thing typed, and stands still while the page is hidden.
  useEffect(() => { if (!ticking) return; const t = setInterval(() => { if (!document.hidden) setSec((s) => s + 1); }, 1000); return () => clearInterval(t); }, [ticking]);

  const given = useMemo(() => readCases(parts), [parts]);
  const all = useMemo<Case[]>(() => [...given, ...mine.flatMap((m) => { const args = readInput(m.line); return args ? [{ args, want: m.want.trim() ? asJson(m.want) : null, mine: true }] : []; })], [given, mine]);

  const keep = async (passed: boolean | undefined, ran: boolean) => {
    if (!problem) return false;
    const r = await fetch("/api/code/coach", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "save", slug: problem.titleSlug, title: problem.title, language: lang, code, ran, ...(passed === undefined ? {} : { passed }), ...(sec ? { seconds: sec } : {}), helpUsed }),
    }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setSaveErr(true); return false; }
    setSaved(true); setSaveErr(false); notifyDataChanged("code");
    setTries((t) => [{ id: r.data?.id, slug: problem.titleSlug, title: problem.title, language: lang, code, ran, ...(passed === undefined ? {} : { passed }), ...(sec ? { seconds: sec } : {}), helpUsed, at: new Date().toISOString() } as Attempt, ...(t ?? [])]);
    return true;
  };
  const execute = async () => {
    if (running || !code.trim()) return;
    setRunning(true); setStage("Running"); setRun(null); setChecks(null);
    const body = stdin.trim() ? null : harness(lang, code, all), r = await runCode(lang, body ?? code, stdin, setStage);
    setRunning(false);
    if (!body || r.error) { setRun(r); return; }
    const { checks: out, rest } = readChecks(r.stdout, all);
    if (!out.some(Boolean)) { setRun({ ...r, ok: false, stdout: rest }); return; }
    setChecks({ cases: all, out, ms: out.reduce((n, c) => n + (c?.ms ?? 0), 0) });
    const good = given.length > 0 && out.every((c) => c && c.pass !== false);
    if (good) { setTicking(false); sound.success(); if (keptCode.current !== code) { keptCode.current = code; if (!(await keep(true, true))) keptCode.current = ""; } }
  };

  const res = useRef<HTMLDivElement>(null);
  useEffect(() => { if (checks || run) res.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [checks, run]);

  const askCoach = async (level: Level) => {
    if (!problem) return;
    setCoachBusy(level); setCoaching(null);
    const j = await fetch("/api/code/coach", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "coach", level,
        title: problem.title, statement: problem.statement,
        language: lang, code,
        runOutput: run ? `${run.stdout}\n${run.stderr}`.trim() : "",
      }),
    }).then((r) => r.json()).catch(() => null);
    setCoachBusy(null);
    if (j?.ok) {
      setCoaching(j.data as Coaching);
      setHelpUsed((h) => (h.includes(level) ? h : [...h, level]));
    } else {
      setCoaching({ response: j?.error ?? "Couldn't get help just now.", code: "", complexity: "", level });
    }
  };

  const save = async () => {
    if (!problem || !code.trim()) return;
    setSaved(true); setSaveErr(false);
    if (!(await keep(checks ? checks.out.every((c) => c && c.pass !== false) : undefined, !!run?.ok || !!checks))) setSaved(false);
  };
  /** The answer and what it was about, as a page in the brain. */
  const note = async () => {
    if (!problem) return;
    setNoted("busy");
    const tags = ["leetcode", ...problem.topics.slice(0, 4).map((t) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))].map((t) => `#${t}`).join(" ");
    const md = [`[${problem.title}](${problem.link}), ${problem.difficulty.toLowerCase()}. ${tags}`, "## What made it work", "", "## Code", `\`\`\`${LANGS.find((l) => l.key === lang)!.ext}\n${code.trimEnd()}\n\`\`\``, ...(coaching?.complexity ? [coaching.complexity] : [])].join("\n\n");
    const r = await fetch("/api/brain", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ op: "add", title: problem.title, folder: "Code", md }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setNoted((r.data as { id: string }).id); notifyDataChanged("notes"); } else { setNoted(null); setSaveErr(true); }
  };

  /**
   * Hand the solution to the push page.
   *
   * sessionStorage rather than a query string: a whole solution does not
   * belong in a URL, and this survives exactly one navigation, which is all it
   * needs to.
   */
  const sendToPush = () => {
    try {
      sessionStorage.setItem("sage:push-draft", JSON.stringify({
        title: problem?.title ?? "",
        url: problem?.link ?? "",
        code,
        language: lang,
      }));
    } catch {
      // Private mode, or a full quota. The push page still opens; he pastes.
    }
    router.push("/push");
  };

  const copy = async () => {
    await navigator.clipboard.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const right = checks?.out.filter((c) => c && c.pass !== false).length ?? 0, due = dueOf(solved ?? []).length, done = solved?.find((x) => x.slug === problem?.titleSlug);
  const go = (v: View) => router.push(v === "solve" ? "/code" : `/code?v=${v}`);

  return (
    <div className="k-page cl">
      <Scenery plate={plateFor(problem?.topics ?? [])}>
        <div>
          <h1 className="k-h1">{view === "path" ? "The path" : view === "scratch" ? "Scratch" : problem ? problem.title : loadErr ? "That one would not open" : "Opening today's problem"}</h1>
          <p className="k-sub">{view === "path" ? "Fifteen ways of thinking, each leaning on the ones before." : view === "scratch" ? "Code that belongs to no problem." : problem ? [problem.difficulty[0] + problem.difficulty.slice(1).toLowerCase(), problem.topics.slice(0, 4).join(", ")].filter(Boolean).join(". ") : ""}{view === "solve" && done && <>. <span className="cl-done">{done.shown ? "You were shown this one" : `Solved ${done.times === 1 ? "once" : `on ${done.times} days`}`}, last on {WHEN.format(new Date(done.last)).split(",")[0]}.</span></>}</p>
        </div>
        <div className="cl-act">
          <div className="pick" role="group" aria-label="Code">{([["solve", "Solve"], ["path", "Path"], ["scratch", "Scratch"]] as const).map(([v, l]) => <button key={v} aria-pressed={view === v} onClick={() => go(v)}>{l}{v === "path" && due > 0 ? ` ${due}` : ""}</button>)}</div>
          <button className="act go" onClick={() => setPicking((v) => !v)} aria-expanded={picking}><Search aria-hidden /> {picking ? "Close" : "Pick a problem"}</button>
          {slug && <button className="act" onClick={() => router.push("/code")}>Today&rsquo;s problem</button>}
          {view === "solve" && problem && <a className="act" href={problem.link} target="_blank" rel="noreferrer"><ExternalLink aria-hidden /> LeetCode</a>}
        </div>
      </Scenery>

      {picking && (
        <section className="k-card cl-picker">
          <div className="cl-pickrow">
            <input className="fld" autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="A name or a number, like two sum or 146" aria-label="Find a problem" />
            <div className="pick" role="group" aria-label="How hard">{[["", "Any"], ["EASY", "Easy"], ["MEDIUM", "Medium"], ["HARD", "Hard"]].map(([k, l]) => <button key={k} aria-pressed={difficulty === k} onClick={() => setDifficulty(k)}>{l}</button>)}</div>
          </div>
          {searching && <p className="k-note"><i className="spin-b" aria-hidden /> Looking</p>}
          {searchErr && <p className="k-err" role="alert">{searchErr}</p>}
          {results && results.length === 0 && !searching && !searchErr && <p className="k-note">Nothing matched. Try the number, or fewer words.</p>}
          <ul>
            {(results ?? []).map((r) => (
              <li key={r.titleSlug}><button onClick={() => open(r)} disabled={r.paidOnly} title={r.paidOnly ? "Only for paying LeetCode members" : undefined}>
                <span>{r.frontendId}</span><b>{r.title}</b>{r.paidOnly && <Lock aria-label="Paid" />}<span>{r.difficulty[0] + r.difficulty.slice(1).toLowerCase()}</span><span>{Math.round(r.acRate)}% solve it</span>
              </button></li>
            ))}
          </ul>
        </section>
      )}

      {view === "path" && <PathView solved={solved} failed={failed} />}
      {view === "scratch" && <Scratch />}
      {view === "solve" && loadErr && <section className="k-card"><p className="k-err">{loadErr} Pick another, or <button className="act" onClick={() => void load()}>Try again</button></p></section>}
      {view === "solve" && problem && (
        <div className="cl-grid">
          <section className="k-card cl-read">
            <div className="pick" role="tablist" aria-label="Beside the editor">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}{t === "Hints" && problem.hints.length > 0 ? ` ${problem.hints.length}` : t === "Attempts" && tries?.length ? ` ${tries.length}` : ""}</button>)}</div>
            <div className="cl-pane" role="tabpanel" aria-label={tab}>
              {tab === "Problem" && parts.map((p, i) => p.kind === "text" ? <p key={i}>{p.text}</p>
                : p.kind === "example" ? <div key={i} className="cl-ex"><h2>{p.title}</h2>{p.rest && <p>{p.rest}</p>}<dl>{p.rows.map((r) => <div key={r.k}><dt>{r.k}</dt><dd>{r.v}</dd></div>)}</dl></div>
                : <div key={i} className="cl-lim"><h2>Limits</h2><ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul></div>)}

              {tab === "Coach" && (
                <>
                  <p>It will not solve it for you unless you ask for the solution outright.</p>
                  <div className="cl-levels">{LEVELS.map((l) => <button key={l.key} onClick={() => void askCoach(l.key)} disabled={!!coachBusy}><b>{l.label}{coachBusy === l.key ? <i className="spin-b" aria-hidden /> : helpUsed.includes(l.key) && <Check aria-label="Used" />}</b><small>{l.hint}</small></button>)}</div>
                  {coaching && (
                    <div className="cl-said" aria-live="polite">
                      <p>{coaching.response}</p>
                      {coaching.complexity && <p className="k-note">{coaching.complexity}</p>}
                      {coaching.code && <><pre>{coaching.code}</pre><button className="act" onClick={() => { setCode(coaching.code); setSaved(false); }}>Put it in the editor</button></>}
                    </div>
                  )}
                </>
              )}

              {tab === "Hints" && (problem.hints.length ? <ol className="cl-hints">{problem.hints.map((h, i) => <li key={i}><details><summary>Hint {i + 1}</summary><p>{h.replace(/<[^>]+>/g, "")}</p></details></li>)}</ol> : <p>LeetCode gives none for this one.</p>)}

              {tab === "Attempts" && (tries === null ? <p>Looking for earlier ones</p> : tries.length ? <ol className="cl-tries">{tries.map((t, i) => <li key={t.id ?? i}><div><b>{t.passed ? "Right on every example" : t.passed === false ? "Not right yet" : t.ran ? "It ran" : "Kept"}</b><small>{WHEN.format(new Date(t.at))}, {LANGS.find((l) => l.key === t.language)?.label ?? t.language}{t.seconds ? `, ${mmss(t.seconds)}` : ""}{t.helpUsed.includes("solution") ? ", shown the answer" : t.helpUsed.length ? ", with help" : ""}</small></div><button className="act" disabled={!t.code || !isLang(t.language)} onClick={() => { if (!isLang(t.language)) return; const l = t.language; setLang(l); setDrafts((d) => ({ ...d, [l]: t.code })); setChecks(null); setRun(null); }}><RotateCcw aria-hidden /> Open</button></li>)}</ol> : <p>None yet. When an answer gets every example right it is kept here by itself.</p>)}
            </div>
          </section>

          <section className="k-card cl-write">
            <header>
              <select className="fld" value={lang} onChange={(e) => setLang(e.target.value as LangKey)} aria-label="Language">{LANGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
              <span className="cl-time"><button className="act" onClick={() => setTicking(!ticking)} aria-label={`${ticking ? "Stop" : "Start"} the clock, ${mmss(sec)}`}>{ticking ? <Pause aria-hidden /> : <Play aria-hidden />} {mmss(sec)}</button>{sec > 0 && !ticking && <button className="act icon" onClick={() => { setSec(0); setDrafts((d) => ({ ...d, [lang]: problem.snippets[lang] ?? "" })); setChecks(null); setRun(null); setSaved(false); }} aria-label="Start from nothing: the clock and this code" title="Start from nothing"><RotateCcw aria-hidden /></button>}</span>
              <button className="act icon" onClick={copy} disabled={!code.trim()} aria-label={copied ? "Copied" : "Copy the code"} title="Copy">{copied ? <Check aria-hidden /> : <Copy aria-hidden />}</button>
              <button className="act" onClick={() => void save()} disabled={saved || !code.trim()}>{saved ? <Check aria-hidden /> : <Save aria-hidden />} {saved ? "Saved" : "Save"}</button>
              {/* Solving it and filing it are one thought, so they are one press apart. */}
              <button className="act" onClick={sendToPush} disabled={!code.trim()}><Upload aria-hidden /> Push</button>
              <button className="act" onClick={() => void note()} disabled={!code.trim() || !!noted}><BrainCircuit aria-hidden /> {noted && noted !== "busy" ? "In your brain" : "To brain"}</button>
              <button className="act go" onClick={() => void execute()} disabled={running || !code.trim()} title="Ctrl or ⌘ and Enter">{running ? <i className="spin-b" aria-hidden /> : <Play aria-hidden />} {running ? stage : "Run"}</button>
            </header>
            {saveErr && <p className="k-err" role="alert">That did not save. The code is still here, so try again.</p>}
            {noted && noted !== "busy" && <p className="k-note">It is a page in your brain now. <Link href={`/board?n=${noted}`}>Say what made it work</Link></p>}
            <Editor code={code} lang={lang} label="Your solution" onRun={() => void execute()} onChange={(v) => { setCode(v); setSaved(false); if (!ticking && !checks) setTicking(true); }} />
            <div ref={res} className="cl-res">{checks && (
              <div className={cn("cl-checks", right === checks.cases.length ? "ok" : "bad")} role="status">
                <h2>{right === checks.cases.length ? `All ${right} right` : `${right} of ${checks.cases.length} right`}<small>{checks.ms < 1 ? "under a millisecond" : `${Math.round(checks.ms)} ms`}{right === checks.cases.length && sec ? `, solved in ${mmss(sec)}` : ""}</small></h2>
                <ol>{checks.cases.map((c, i) => { const r = checks.out[i], bad = !r || r.pass === false; return (
                  <li key={i}><details open={bad || undefined}><summary>{bad ? <X aria-label="Wrong" /> : <Check aria-label="Right" />}<span>{c.mine ? "Yours" : `Example ${i + 1}`}</span>{r?.loose && <small>in another order</small>}{r && r.pass === null && <small>nothing to hold it against</small>}</summary>
                    <dl><div><dt>Given</dt><dd>{show(c)}</dd></div>{c.want !== null && <div><dt>Wanted</dt><dd>{c.want}</dd></div>}<div><dt>Got</dt><dd>{!r ? "It stopped before this one" : r.err ?? r.got}</dd></div>{r?.said && <div><dt>Printed</dt><dd>{r.said}</dd></div>}</dl></details></li>
                ); })}</ol>
              </div>
            )}
            {run && <Out run={run} />}</div>
            <details className="cl-stdin"><summary>{CAN_CHECK.includes(lang) ? `${all.length} thing${all.length === 1 ? "" : "s"} to try it on` : "Give it something to read"}</summary>
              {CAN_CHECK.includes(lang) ? <>
                {given.length > 0 && <p className="k-note">{given.length} come from the problem. Add your own, written the same way.</p>}
                <ul>{mine.map((m, i) => { const bad = m.line.trim() && !readInput(m.line); return <li key={i}><input className="fld" value={m.line} placeholder={given[0] ? show(given[0]) : "nums = [1,2,3], k = 2"} aria-label={`What to give it, ${i + 1}`} aria-invalid={!!bad} onChange={(e) => setMine((a) => a.map((x, j) => (j === i ? { ...x, line: e.target.value } : x)))} /><input className="fld" value={m.want} placeholder="what it should give back" aria-label={`What it should give back, ${i + 1}`} onChange={(e) => setMine((a) => a.map((x, j) => (j === i ? { ...x, want: e.target.value } : x)))} /><button className="act icon" onClick={() => setMine((a) => a.filter((_, j) => j !== i))} aria-label={`Take out ${i + 1}`}><X aria-hidden /></button>{bad && <p className="k-err">That can&rsquo;t be read. Write it like the examples.</p>}</li>; })}</ul>
                <button className="act" onClick={() => setMine((a) => [...a, { line: "", want: "" }])}><Plus aria-hidden /> Add one</button>
              </> : <p className="k-note">Checking against the examples works in Python, JavaScript and TypeScript. In {LANGS.find((l) => l.key === lang)!.label} your whole program is run as it is.</p>}
              <textarea className="fld" value={stdin} onChange={(e) => setStdin(e.target.value)} placeholder="Or standard input, and it is run as a whole program" aria-label="Standard input" rows={2} /></details>
            <p className="k-note">Submitting happens on LeetCode, since that needs your login and no other app should ask for it. Copy, paste, submit.</p>
          </section>
        </div>
      )}
    </div>
  );
}
