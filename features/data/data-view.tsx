"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUp, BookmarkPlus, FileSpreadsheet, Play, Square, Upload, X } from "lucide-react";
import { fileName, loader, LOOK, questions, rubError, toCsv, type Shape } from "@/core/data";
import { Scenery } from "@/components/kit";
import { Editor } from "@/features/coding/editor";
import { tell } from "@/features/brain/use-brain";
import { Charts } from "@/features/python/charts";
import { runPython, STAGE, stopPython, type PyFile, type PyRun } from "@/features/python/run";
import { notifyDataChanged } from "@/lib/live";
import "@/components/page.css";
import "@/components/kit.css";
import "@/features/coding/code-lab.css";
import "./data.css";

interface Turn { id: string; q: string; code: string; run: PyRun | null; busy: string; bad: string; kept?: "saving" | "saved" | "failed" }
const MOST = 25 * 1024 * 1024, KIND = /\.(csv|tsv|txt|xlsx?|xlsm|json)$/i;
type Row = Record<string, unknown>;
const get = async <T,>(u: string): Promise<T> => { const j = await fetch(u).then((r) => r.json()); if (!j?.ok) throw new Error(); return j.data as T; };
/** What SAGE holds already, as tables. */
const MINE: { name: string; file: string; read: () => Promise<Row[]> }[] = [
  { name: "Spending", file: "spending.csv", read: async () => (await get<{ expenses: { date: string; merchant: string; category: string; amount: number; account?: string }[] }>("/api/expenses")).expenses.map((e) => ({ Date: e.date, Merchant: e.merchant, Category: e.category, Amount: e.amount, Account: e.account ?? "" })) },
  { name: "Study hours", file: "study.csv", read: async () => { const d = await get<{ subjects: { id: string; name: string }[]; sessions: { subjectId: string; minutes: number; at: string }[] }>("/api/study?days=365"); return d.sessions.map((s) => ({ Date: s.at, Subject: d.subjects.find((x) => x.id === s.subjectId)?.name ?? "Other", Minutes: s.minutes })); } },
  { name: "Health", file: "health.csv", read: async () => (await get<{ series: Row[] }>("/api/health?days=180")).series.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v === null || typeof v !== "object"))) },
];

export function DataView() {
  const [files, setFiles] = useState<PyFile[]>([]), [look, setLook] = useState<{ shape: Shape[]; run: PyRun } | null>(null), [busy, setBusy] = useState(""), [bad, setBad] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]), [q, setQ] = useState(""), [over, setOver] = useState(false), pick = useRef<HTMLInputElement>(null), end = useRef<HTMLDivElement>(null), going = useRef(0);
  const names = files.map((f) => f.name), put = (id: string, by: Partial<Turn>) => setTurns((t) => t.map((x) => (x.id === id ? { ...x, ...by } : x)));
  useEffect(() => () => stopPython(), []);

  const read = async (next: PyFile[]) => {
    const mine = ++going.current; setBad(""); setBusy(STAGE.start);
    const run = await runPython(LOOK, { before: loader(next.map((f) => f.name)), files: next, onStage: (s) => { if (mine === going.current) setBusy(s === "run" ? "Reading it" : STAGE[s]); } });
    if (mine !== going.current) return;
    setBusy("");
    let shape: Shape[] = []; try { shape = JSON.parse(run.stdout.trim().split("\n").at(-1) ?? "[]") as Shape[]; } catch { /* said below */ }
    if (!run.ok || !shape.length) { setBad(run.error ?? (/There was no table/.test(run.stderr) ? "There was no table in that." : "That file could not be read as a table. Try saving it as a CSV.")); return; }
    setFiles(next); setLook({ shape, run });
  };
  const take = async (list: File[]) => {
    const ok = list.filter((f) => KIND.test(f.name));
    if (!ok.length) { if (list.length) setBad("Bring a CSV, an Excel file or JSON."); return; }
    if ([...ok].reduce((n, f) => n + f.size, files.reduce((n, f) => n + f.bytes.byteLength, 0)) > MOST) { setBad("That is more than 25 MB, which is more than a browser can take in comfortably."); return; }
    const next = [...files]; for (const f of ok.slice(0, 6 - files.length)) next.push({ name: fileName(f.name, next.map((x) => x.name)), bytes: await f.arrayBuffer() });
    await read(next);
  };
  const own = async (m: (typeof MINE)[number]) => {
    setBad(""); setBusy(`Getting your ${m.name.toLowerCase()}`);
    try { const rows = await m.read(); if (!rows.length) { setBusy(""); setBad(`There is nothing under ${m.name.toLowerCase()} yet.`); return; } await read([...files, { name: fileName(m.file, names), bytes: new TextEncoder().encode(toCsv(rows)).buffer as ArrayBuffer }]); }
    catch { setBusy(""); setBad("That did not load. Try it again."); }
  };
  const drop = (name: string) => { const next = files.filter((f) => f.name !== name); if (next.length) void read(next); else { going.current++; stopPython(); setFiles([]); setLook(null); setBusy(""); setTurns([]); } };

  const go = (code: string, id: string) => runPython(code, { before: loader(names), files, onStage: (s) => put(id, { busy: s === "run" ? "Working it out" : STAGE[s] }) });
  const write = async (ask: string, failed?: { code: string; error: string }): Promise<{ code?: string; error?: string }> => {
    const j = await fetch("/api/data/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q: ask, tables: look!.shape.map((t) => ({ ...t, name: t.name.slice(0, 120) })), before: turns.filter((t) => t.run?.ok).slice(-3).map((t) => ({ q: t.q, code: t.code.slice(0, 12_000) })), failed }) }).then((r) => r.json()).catch(() => null);
    return j?.ok ? { code: j.data.code as string } : { error: j?.error ?? "Nothing answered. Check the connection and try again." };
  };
  const ask = async (text: string) => {
    const t = text.trim(); if (!t || !look || turns.some((x) => x.busy)) return;
    const id = crypto.randomUUID(); setQ(""); setTurns((x) => [...x, { id, q: t, code: "", run: null, busy: "Writing the Python", bad: "" }]);
    requestAnimationFrame(() => end.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
    let w = await write(t); if (!w.code) { put(id, { busy: "", bad: w.error! }); return; }
    put(id, { code: w.code }); let run = await go(w.code, id);
    // Once more with what went wrong, which is usually enough. What it quoted is rubbed out first.
    if (!run.ok && !run.error && !run.timedOut && run.stderr !== "Stopped.") { put(id, { busy: "That one failed, writing it again" }); w = await write(t, { code: w.code, error: rubError(run.stderr) }); if (w.code) { put(id, { code: w.code }); run = await go(w.code, id); } }
    put(id, { busy: "", run });
  };
  const again = async (t: Turn) => { put(t.id, { busy: "Working it out", bad: "", run: null }); put(t.id, { run: await go(t.code, t.id), busy: "" }); };
  const keep = async (t: Turn) => {
    put(t.id, { kept: "saving" }); const cell = (v: unknown) => String(v ?? "").replace(/\|/g, "/").replace(/\n/g, " ");
    const md = [t.run!.stdout.trim(), ...t.run!.rich.flatMap((r) => (r.table ? [`**${r.table.title || "Table"}**`, ...r.table.rows.slice(0, 20).map((x) => `- ${x.map(cell).join(", ")}`)] : [])), `From ${names.join(", ")}.`, "```python", t.code, "```"].join("\n\n").replace(/\n\n- /g, "\n- ");
    const r = await tell({ op: "add", title: t.q.slice(0, 90).replace(/[[\]#|?]/g, ""), md, folder: "Data" }); put(t.id, { kept: r.ok ? "saved" : "failed" }); if (r.ok) notifyDataChanged("notes");
  };

  const some = questions(look?.shape ?? []), working = turns.some((t) => t.busy);
  return (
    <div className="k-page dt" onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }} data-over={over || undefined}>
      <Scenery plate="office"><div><h1 className="k-h1">Data</h1><p className="k-sub">Ask a spreadsheet a question. The file is read on this device and stays on it.</p></div></Scenery>
      <input ref={pick} type="file" multiple hidden accept=".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.json" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />

      <section className="k-card dt-files" aria-label="Tables">
        {files.map((f) => <span key={f.name} className="dt-file"><FileSpreadsheet aria-hidden />{f.name}<button onClick={() => drop(f.name)} disabled={!!busy || working} aria-label={`Take ${f.name} away`}><X aria-hidden /></button></span>)}
        <button className={`act${files.length ? "" : " go"}`} onClick={() => pick.current?.click()} disabled={!!busy || working || files.length >= 6}><Upload aria-hidden /> {files.length ? "Add another" : "Open a file"}</button>
        {MINE.filter((m) => !names.some((n) => n.startsWith(m.file.split(".")[0]))).map((m) => <button key={m.name} className="act" onClick={() => void own(m)} disabled={!!busy || working || files.length >= 6}>Your {m.name.toLowerCase()}</button>)}
        {busy && <p className="k-note" role="status"><i className="spin-b" aria-hidden /> {busy}</p>}
        {bad && <p className="k-err" role="alert">{bad}</p>}
      </section>

      {!look && !busy && (
        <section className="k-card dt-none"><h2>Bring a bank statement, marks, or anything with rows</h2><p className="k-note">CSV, Excel or JSON, or drop it anywhere here. Gemini writes the Python from the names of the columns and the shape of what is in them, such as 99/99/9999. It is never sent a value.</p></section>
      )}

      {look && <>
        <section className="k-card dt-look"><details open={!turns.length}><summary>{look.shape.map((t) => `${t.rows.toLocaleString("en-IN")} rows, ${t.cols.length} columns`).join(" and ")}</summary><Charts rich={look.run.rich} /></details></section>
        {turns.map((t) => (
          <section key={t.id} className="k-card dt-turn" aria-label={t.q} aria-busy={!!t.busy}>
            <h2>{t.q}</h2>
            {t.busy && <p className="k-note" role="status"><i className="spin-b" aria-hidden /> {t.busy} {t.code && <button className="act" onClick={stopPython}><Square aria-hidden /> Stop</button>}</p>}
            {t.bad && <p className="k-err" role="alert">{t.bad}</p>}
            {t.run && <div className="dt-out">
              {t.run.stdout.trim() && <p className="dt-say">{t.run.stdout.trim()}</p>}
              <Charts rich={t.run.rich} />
              {(t.run.error ?? t.run.stderr) && !t.run.ok && <><p className="k-err">{t.run.error ?? "The Python did not work. Ask it another way, or mend it below."}</p>{!t.run.error && <pre className="dt-err">{t.run.stderr}</pre>}</>}
              {t.run.ok && !t.run.stdout.trim() && !t.run.rich.length && <p className="k-note">It ran and had nothing to say.</p>}
            </div>}
            {t.code && !t.busy && <footer>
              <details><summary>The Python</summary><Editor code={t.code} lang="python3" label="The Python" onChange={(code) => put(t.id, { code })} onRun={() => void again(t)} /><button className="act" onClick={() => void again(t)}><Play aria-hidden /> Run it again</button></details>
              {t.run?.ok && <button className="act" disabled={t.kept === "saving" || t.kept === "saved"} onClick={() => void keep(t)}><BookmarkPlus aria-hidden /> {{ saving: "Keeping it", saved: "In your notes", failed: "Not kept. Try again" }[t.kept!] ?? "Keep as a note"}</button>}
            </footer>}
          </section>
        ))}
        <div ref={end} className="dt-ask">
          {!turns.length && <div className="dt-some">{some.map((s) => <button key={s} className="act" onClick={() => void ask(s)}>{s}</button>)}</div>}
          <form onSubmit={(e) => { e.preventDefault(); void ask(q); }}><input className="fld" value={q} onChange={(e) => setQ(e.target.value)} placeholder={turns.length ? "And then?" : "Where did most of it go?"} aria-label="Ask about the table" maxLength={800} enterKeyHint="send" /><button className="act go" disabled={!q.trim() || working || !!busy} aria-label="Ask"><ArrowUp aria-hidden /></button></form>
        </div>
      </>}
    </div>
  );
}
