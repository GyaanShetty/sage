"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check, Copy, ExternalLink, Lock, Play, Save, Search, Upload,
} from "lucide-react";
import { Scenery } from "@/components/kit";
import type { Plate } from "@/components/plates";
import { readStatement } from "@/core/code/statement";
import { tint } from "@/core/code/tint";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";
import "@/components/page.css";
import "./code-lab.css";
import { onTab, onShiftTab, onEnter, onCloseBracket, type EditState } from "./indent";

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
 * editor, running your code against your own test input on a sandboxed public
 * runner, and a coach that refuses to hand you the answer unless you
 * explicitly ask for it. Then one button copies the solution for pasting.
 */

const LANGS = [
  { key: "python3", label: "Python" },
  { key: "cpp", label: "C++" },
  { key: "java", label: "Java" },
  { key: "javascript", label: "JavaScript" },
  { key: "typescript", label: "TypeScript" },
  { key: "golang", label: "Go" },
  { key: "rust", label: "Rust" },
] as const;
type LangKey = (typeof LANGS)[number]["key"];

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

interface RunResult {
  ok: boolean; stdout: string; stderr: string; code: number | null; error?: string; timedOut: boolean;
}
interface Coaching { response: string; code: string; complexity: string; level: Level }

/** The machine behind the title, by what the problem is about, so two problems in a row rarely look the same. */
const plateFor = (topics: string[]): Plate => { const t = topics.join(" ").toLowerCase(); return /math|dynamic|bit|number/.test(t) ? "gauges" : /graph|tree|search|union/.test(t) ? "console" : /string|stack|queue|design|linked/.test(t) ? "rig" : "office"; };
const TABS = ["Problem", "Coach", "Hints"] as const;

export function CodeLab({ slug }: { slug?: string }) {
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
  const [stdin, setStdin] = useState("");
  const [run, setRun] = useState<RunResult | null>(null);
  const [running, setRunning] = useState(false);
  const [coaching, setCoaching] = useState<Coaching | null>(null);
  const [coachBusy, setCoachBusy] = useState<Level | null>(null);
  const [helpUsed, setHelpUsed] = useState<Level[]>([]);
  const [saved, setSaved] = useState(false);
  const [saveErr, setSaveErr] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>("Problem");
  const under = useRef<HTMLPreElement>(null);
  const parts = useMemo(() => (problem ? readStatement(problem.statement) : []), [problem]);
  const tinted = useMemo(() => tint(code, lang), [code, lang]);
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

  // Starter code, once per language, and never over an existing draft.
  useEffect(() => {
    if (!problem) return;
    setDrafts((d) => (d[lang] !== undefined ? d : { ...d, [lang]: problem.snippets[lang] ?? "" }));
  }, [problem, lang]);

  const execute = async () => {
    setRunning(true); setRun(null);
    const j = await fetch("/api/code/run", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ lang, source: code, stdin }),
    }).then((r) => r.json()).catch(() => null);
    setRunning(false);
    setRun(j?.ok ? (j.data as RunResult) : { ok: false, stdout: "", stderr: "", code: null, timedOut: false, error: j?.error ?? "The runner didn't answer." });
  };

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
    const r = await fetch("/api/code/coach", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        action: "save", slug: problem.titleSlug, title: problem.title,
        language: lang, code, ran: !!run?.ok, helpUsed,
      }),
    }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) { setSaved(false); setSaveErr(true); }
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

  const type = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Editor behaviour, not textarea behaviour: Tab moves a whole selected block
    // instead of replacing it, and Enter carries the indentation, which in
    // Python is the syntax.
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); if (!running && code.trim()) void execute(); return; }
    const el = e.currentTarget, st = { value: code, start: el.selectionStart, end: el.selectionEnd };
    let next: EditState | null = null;
    if (e.key === "Tab") next = e.shiftKey ? onShiftTab(st) : onTab(st);
    else if (e.key === "Enter") next = onEnter(st);
    else if (/^[}\])]$/.test(e.key)) next = onCloseBracket(st, e.key);
    if (!next) return;
    e.preventDefault();
    setCode(next.value); setSaved(false);
    // After React commits, not before: a selection set against the old value lands in the wrong place.
    const { start, end } = next;
    requestAnimationFrame(() => { el.selectionStart = start; el.selectionEnd = end; });
  };
  const lines = code.split("\n").length;

  return (
    <div className="k-page cl">
      <Scenery plate={plateFor(problem?.topics ?? [])}>
        <div>
          <h1 className="k-h1">{problem ? problem.title : loadErr ? "That one would not open" : "Opening today's problem"}</h1>
          <p className="k-sub">{problem ? [problem.difficulty[0] + problem.difficulty.slice(1).toLowerCase(), problem.topics.slice(0, 4).join(", ")].filter(Boolean).join(". ") : ""}</p>
        </div>
        <div className="cl-act">
          <button className="act go" onClick={() => setPicking((v) => !v)} aria-expanded={picking}><Search aria-hidden /> {picking ? "Close" : "Pick a problem"}</button>
          {slug && <button className="act" onClick={() => router.push("/code")}>Today&rsquo;s problem</button>}
          {problem && <a className="act" href={problem.link} target="_blank" rel="noreferrer"><ExternalLink aria-hidden /> LeetCode</a>}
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

      {loadErr && <section className="k-card"><p className="k-err">{loadErr} Pick another, or <button className="act" onClick={() => void load()}>Try again</button></p></section>}
      {problem && (
        <div className="cl-grid">
          <section className="k-card cl-read">
            <div className="pick" role="tablist" aria-label="Beside the editor">{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}{t === "Hints" && problem.hints.length > 0 ? ` ${problem.hints.length}` : ""}</button>)}</div>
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
                      {coaching.code && <><pre>{coaching.code}</pre><button className="act" onClick={() => setCode(coaching.code)}>Put it in the editor</button></>}
                    </div>
                  )}
                </>
              )}

              {tab === "Hints" && (problem.hints.length ? <ol className="cl-hints">{problem.hints.map((h, i) => <li key={i}><details><summary>Hint {i + 1}</summary><p>{h.replace(/<[^>]+>/g, "")}</p></details></li>)}</ol> : <p>LeetCode gives none for this one.</p>)}
            </div>
          </section>

          <section className="k-card cl-write">
            <header>
              <select className="fld" value={lang} onChange={(e) => setLang(e.target.value as LangKey)} aria-label="Language">{LANGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
              <button className="act icon" onClick={copy} disabled={!code.trim()} aria-label={copied ? "Copied" : "Copy the code"} title="Copy">{copied ? <Check aria-hidden /> : <Copy aria-hidden />}</button>
              <button className="act" onClick={() => void save()} disabled={saved || !code.trim()}>{saved ? <Check aria-hidden /> : <Save aria-hidden />} {saved ? "Saved" : "Save"}</button>
              {/* Solving it and filing it are one thought, so they are one press apart. */}
              <button className="act" onClick={sendToPush} disabled={!code.trim()}><Upload aria-hidden /> Push</button>
              <button className="act go" onClick={() => void execute()} disabled={running || !code.trim()} title="Ctrl or ⌘ and Enter">{running ? <i className="spin-b" aria-hidden /> : <Play aria-hidden />} {running ? "Running" : "Run"}</button>
            </header>
            {saveErr && <p className="k-err" role="alert">That did not save. The code is still here, so try again.</p>}
            <div className="cl-ed">
              <pre ref={under} aria-hidden><span className="cl-no">{Array.from({ length: lines }, (_, i) => i + 1).join("\n")}</span><code>{tinted.map((x, i) => (x.t ? <i key={i} className={`t-${x.t}`}>{x.s}</i> : x.s))}{"\n"}</code></pre>
              <textarea className="cl-editor" value={code} onChange={(e) => { setCode(e.target.value); setSaved(false); }} onKeyDown={type} onScroll={(e) => { if (under.current) { under.current.scrollTop = e.currentTarget.scrollTop; under.current.scrollLeft = e.currentTarget.scrollLeft; } }} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Write it here" aria-label="Your solution" wrap="off" />
            </div>
            <details className="cl-stdin"><summary>Give it something to read</summary><textarea className="fld" value={stdin} onChange={(e) => setStdin(e.target.value)} placeholder="Whatever your program reads from standard input" aria-label="Test input" rows={3} /></details>
            {run && (
              <div className={cn("cl-out", run.ok ? "ok" : "bad")} role="status">
                <h3>{run.error ? "The runner did not run it" : run.timedOut ? "Ran out of time" : run.ok ? "It ran" : `Stopped with code ${run.code ?? "?"}`}</h3>
                {run.error && <pre>{run.error}</pre>}{run.stdout && <pre>{run.stdout}</pre>}{run.stderr && <pre>{run.stderr}</pre>}
                {!run.error && !run.stdout && !run.stderr && <p className="k-note">It printed nothing.</p>}
              </div>
            )}
            <p className="k-note">Submitting happens on LeetCode, since that needs your login and no other app should ask for it. Copy, paste, submit.</p>
          </section>
        </div>
      )}
    </div>
  );
}
