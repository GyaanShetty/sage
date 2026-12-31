"use client";

import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useCallback, useEffect, useRef, useState } from "react";
import { Search, BookOpen, Brain, Check, FileText, Loader2, Save, Play } from "lucide-react";
import { asArray } from "@/lib/as-array";
import { readJson } from "@/lib/share";
import "@/features/dashboard/command.css";
import "./agent.css";

interface TraceStep { kind: "tool" | "result" | "think"; tool?: string; text: string }
interface Run {
  id: string;
  goal: string;
  status: string;
  startedAt: string;
  result: { report?: string; trace?: TraceStep[] } | null;
}

const TOOL_LABEL: Record<string, string> = { web_search: "Searching the web", knowledge_search: "Reading your knowledge" };

function Icon({ s }: { s: TraceStep }) {
  if (s.kind === "think") return <Brain className="size-3.5" />;
  if (s.tool === "web_search") return <Search className="size-3.5" />;
  if (s.tool === "knowledge_search") return <BookOpen className="size-3.5" />;
  return <FileText className="size-3.5" />;
}

const SUGGEST = ["Best free vector databases in 2026, with tradeoffs", "Summarize what I know about SAGE's architecture", "Compare Gemini vs Claude for agent tool-use"];

export function AgentView() {
  const [task, setTask] = useState("");
  const [running, setRunning] = useState(false);
  const [trace, setTrace] = useState<TraceStep[]>([]);
  const [shown, setShown] = useState(0);
  const [report, setReport] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const [saved, setSaved] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastTask, setLastTask] = useState("");

  /**
   * What the agent has already done.
   *
   * Every run is persisted, and nothing read it back — so the page that exists
   * to show the agent's work showed only an input box, and a report you did
   * not think to save was gone on refresh. Reloaded after each run so a
   * finished report joins the list without a reload.
   */
  const [runs, setRuns] = useState<Run[] | null>(null);
  const loadRuns = useCallback(() => {
    readJson("/api/agent").then((j) => setRuns(asArray<Run>(j?.data))).catch(() => setRuns([]));
  }, []);
  useEffect(loadRuns, [loadRuns]);

  /** Show a past run exactly as a fresh one, trace and all. */
  const openRun = (r: Run) => {
    setLastTask(r.goal);
    setTask(r.goal);
    setError(null);
    setSaved("idle");
    const steps = asArray<TraceStep>(r.result?.trace);
    setTrace(steps);
    setShown(steps.length);
    setReport(r.result?.report ?? null);
  };

  /**
   * Keep the work.
   *
   * The agent's findings lived only in this component's state, so a refresh
   * or a second question threw away everything it had just done. The note
   * keeps the reasoning trail as well as the conclusion — the steps are
   * usually where the useful detail is.
   */
  const save = async () => {
    if (!report || saved === "saving" || saved === "saved") return;
    setSaved("saving");
    const body = [
      report,
      "",
      "— How SAGE got there —",
      ...trace.map((s, i) => `${i + 1}. ${s.text}`.trim()),
    ].join("\n");

    const res = await fetch("/api/note", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: `Research — ${(lastTask || "agent run").slice(0, 80)}`,
        content: body,
      }),
    }).then((r) => r.json()).catch(() => null);

    setSaved(res?.ok === false || !res ? "error" : "saved");
    window.dispatchEvent(new CustomEvent("sage:memory-updated"));
  };

  const run = async (t: string) => {
    const q = t.trim();
    if (!q || running) return;
    setRunning(true); setError(null); setTrace([]); setShown(0); setReport(null);
    setSaved("idle"); setLastTask(q);
    try {
      const res = await fetch("/api/agent", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ task: q }) });
      const j = await res.json();
      if (!j.ok) { setError(j.error ?? "Agent failed."); setRunning(false); return; }
      setTrace(j.data.trace ?? []);
      setReport(j.data.report ?? null);
      loadRuns();
    } catch (err) {
      setError(err instanceof Error ? `Couldn't reach SAGE: ${err.message}` : "Link error — try again.");
      setRunning(false);
    }
  };

  // Reveal the trace step-by-step for the "watch it work" feel.
  useEffect(() => {
    if (!trace.length || shown >= trace.length) { if (trace.length && shown >= trace.length) setRunning(false); return; }
    const t = setTimeout(() => setShown((s) => s + 1), 650);
    return () => clearTimeout(t);
  }, [trace, shown]);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [shown, report]);

  return (
    <div className="pg agentview">
      <PageHead title={running ? "Working on it" : report ? "Report ready" : "What should I look into?"} facts={[running && lastTask, "It plans, searches, reads, and writes it up with sources."]} />
      <div className="pg-split ag-split">
        <div className="pg-stack ag-main">
        <form className="ag-ask" onSubmit={(e) => { e.preventDefault(); void run(task); }}>
          <input className="fld" aria-label="Research task" value={task} onChange={(e) => setTask(e.target.value)} placeholder="What should SAGE look into" />
          <button className="act go" disabled={running || !task.trim()}>{running ? <i className="spin-b" /> : <Play aria-hidden />} {running ? "Working" : "Start"}</button>
        </form>
        {!trace.length && !running && !report && (
          <Standby sight="gyro" title="Ready" actions={SUGGEST.map((q) => <button key={q} className="act" onClick={() => { setTask(q); void run(q); }}>{q}</button>)}>
            Ask a question that takes more than one search. Or try one of these.
          </Standby>
        )}
        {error && <p role="alert" style={{ color: "var(--down)", fontSize: 13 }}>{error}</p>}

        {(running || trace.length > 0) && (
          <div className="agent-trace">
            {running && shown === 0 && trace.length === 0 && (
              <div className="atrace-step"><span className="ats-ic"><Loader2 className="size-3.5 animate-spin" /></span><span className="ats-tx">Thinking it through</span></div>
            )}
            {trace.slice(0, shown).map((s, i) => (
              <div className={`atrace-step ${s.kind}`} key={i}>
                <span className="ats-ic"><Icon s={s} /></span>
                <div>
                  <div className="ats-head">{s.kind === "think" ? "Reasoning" : s.kind === "tool" ? (TOOL_LABEL[s.tool ?? ""] ?? s.tool) : `Got ${s.text}`}</div>
                  {s.kind !== "result" && <div className="ats-tx">{s.text}</div>}
                </div>
              </div>
            ))}
            {shown < trace.length && <div className="atrace-step"><span className="ats-ic"><Loader2 className="size-3.5 animate-spin" /></span><span className="ats-tx">…</span></div>}
          </div>
        )}

        {report && shown >= trace.length && (
          <div className="agent-report">
            <div className="ar-head">
              Report
              <button onClick={save} disabled={saved !== "idle"} className="ar-save">
                {saved === "saved" ? <><Check className="size-3.5" /> Saved to workspace</>
                  : saved === "saving" ? <><Loader2 className="size-3.5 animate-spin" /> Saving</>
                  : saved === "error" ? <><Save className="size-3.5" /> Retry save</>
                  : <><Save className="size-3.5" /> Save as note</>}
              </button>
            </div>
            <div className="ar-body">{report}</div>
          </div>
        )}
        <div ref={endRef} />
        </div>
        <Box title="Past runs" n={runs ? runs.length : <i className="spin-b" />}>
          {runs?.length === 0 && <p className="ag-none">Every report is kept here, with its sources and the steps it took.</p>}
          {runs?.map((r) => (
            <button key={r.id} className="arun" onClick={() => openRun(r)}>
              <span className="arun-when">
                {new Date(r.startedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
              </span>
              <span className="arun-goal">{r.goal}</span>
              <span className={`arun-st${r.status === "done" ? " ok" : ""}`}>{r.status === "done" ? "Done" : r.status === "failed" ? "Failed" : "Running"}</span>
            </button>
          ))}
        </Box>
      </div>
    </div>
  );
}
