"use client";

import { useMemo, useRef } from "react";
import { tint } from "@/core/code/tint";
import type { Rich, Stage } from "@/features/python/run";
import { Charts } from "@/features/python/charts";
import { onTab, onShiftTab, onEnter, onCloseBracket, type EditState } from "./indent";

export const LANGS = [
  { key: "python3", label: "Python", ext: "python" },
  { key: "cpp", label: "C++", ext: "cpp" },
  { key: "java", label: "Java", ext: "java" },
  { key: "javascript", label: "JavaScript", ext: "js" },
  { key: "typescript", label: "TypeScript", ext: "ts" },
  { key: "golang", label: "Go", ext: "go" },
  { key: "rust", label: "Rust", ext: "rust" },
] as const;
export type LangKey = (typeof LANGS)[number]["key"];
export const isLang = (v: unknown): v is LangKey => LANGS.some((l) => l.key === v);

const STAGES: Record<Stage, string> = { start: "Starting Python", packages: "Getting parts", run: "Running" };
export interface RunResult { ok: boolean; stdout: string; stderr: string; code: number | null; error?: string; timedOut: boolean; /** Tables and charts, from Python. */ rich?: Rich[]; here?: boolean }
/** Python runs on this device. If it can't, or for anything else, the code goes to a public runner. */
export const runCode = async (lang: string, source: string, stdin = "", onStage?: (say: string) => void): Promise<RunResult> => {
  if (lang === "python3") { const r = await (await import("@/features/python/run")).runPython(source, { stdin, patience: 20_000, onStage: (s) => onStage?.(STAGES[s]) }); if (!r.error) return { ...r, here: true }; onStage?.("Running it elsewhere"); }
  const j = await fetch("/api/code/run", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ lang, source, stdin }) }).then((r) => r.json()).catch(() => null);
  return j?.ok ? (j.data as RunResult) : { ok: false, stdout: "", stderr: "", code: null, timedOut: false, error: j?.error ?? "The runner didn't answer." };
};

/** Where code is written: a plain text box, with the coloured copy of it drawn underneath. */
export function Editor({ code, lang, label, onChange, onRun }: { code: string; lang: string; label: string; onChange: (v: string) => void; onRun: () => void }) {
  const under = useRef<HTMLPreElement>(null), tinted = useMemo(() => tint(code, lang), [code, lang]), lines = code.split("\n").length;
  const type = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    // Editor behaviour, not textarea behaviour: Tab moves a whole selected block
    // instead of replacing it, and Enter carries the indentation, which in
    // Python is the syntax.
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); onRun(); return; }
    const el = e.currentTarget, st = { value: code, start: el.selectionStart, end: el.selectionEnd };
    let next: EditState | null = null;
    // Escape and then Tab leaves the box, so a keyboard is not stuck in it.
    if (e.key === "Escape") { el.dataset.out = "1"; return; }
    if (e.key === "Tab" && el.dataset.out) { delete el.dataset.out; return; }
    delete el.dataset.out;
    if (e.key === "Tab") next = e.shiftKey ? onShiftTab(st) : onTab(st);
    else if (e.key === "Enter") next = onEnter(st);
    else if (/^[}\])]$/.test(e.key)) next = onCloseBracket(st, e.key);
    if (!next) return;
    e.preventDefault();
    onChange(next.value);
    // After React commits, not before: a selection set against the old value lands in the wrong place.
    const { start, end } = next;
    requestAnimationFrame(() => { el.selectionStart = start; el.selectionEnd = end; });
  };
  return (
    <div className="cl-ed">
      <pre ref={under} aria-hidden><span className="cl-no">{Array.from({ length: lines }, (_, i) => i + 1).join("\n")}</span><code>{tinted.map((x, i) => (x.t ? <i key={i} className={`t-${x.t}`}>{x.s}</i> : x.s))}{"\n"}</code></pre>
      <textarea className="cl-editor" value={code} onChange={(e) => onChange(e.target.value)} onKeyDown={type} onScroll={(e) => { if (under.current) { under.current.scrollTop = e.currentTarget.scrollTop; under.current.scrollLeft = e.currentTarget.scrollLeft; } }} spellCheck={false} autoCapitalize="off" autoCorrect="off" placeholder="Write it here" aria-label={label} wrap="off" />
    </div>
  );
}

export function Out({ run }: { run: RunResult }) {
  return (
    <div className={`cl-out ${run.ok ? "ok" : "bad"}`} role="status">
      <h2>{run.error ? "The runner did not run it" : run.timedOut ? "Ran out of time" : run.ok ? "It ran" : `Stopped with code ${run.code ?? "?"}`}</h2>
      {run.error && <pre>{run.error}</pre>}{run.stdout && <pre>{run.stdout}</pre>}{run.stderr && <pre>{run.stderr}</pre>}
      {run.rich && <Charts rich={run.rich} />}
      {!run.error && !run.stdout && !run.stderr && !run.rich?.length && <p className="k-note">It printed nothing.</p>}
    </div>
  );
}
