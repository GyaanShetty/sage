"use client";

import { useEffect, useRef, useState } from "react";
import { Play, Plus, Trash2 } from "lucide-react";
import type { Scrap } from "@/core/coding/scratch";
import { useFeed } from "@/lib/feed";
import { Editor, isLang, LANGS, Out, runCode, type LangKey, type RunResult } from "./editor";

const START: Record<LangKey, string> = {
  python3: "print(\"hello\")\n", javascript: "console.log(\"hello\");\n", typescript: "const say: string = \"hello\";\nconsole.log(say);\n", golang: "package main\n\nimport \"fmt\"\n\nfunc main() {\n\tfmt.Println(\"hello\")\n}\n",
  cpp: "#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    cout << \"hello\" << endl;\n}\n", java: "public class Main {\n    public static void main(String[] args) {\n        System.out.println(\"hello\");\n    }\n}\n", rust: "fn main() {\n    println!(\"hello\");\n}\n",
};
const fresh = (): Scrap => ({ id: crypto.randomUUID(), name: "", lang: "python3", code: START.python3, stdin: "", at: "" });

/** Code that belongs to no problem: try a thing, and find it again. */
export function Scratch() {
  const feed = useFeed<Scrap[]>("/api/code/scratch", {}), [mine, setMine] = useState<Scrap[] | null>(null), list = mine ?? (feed.old ? null : feed.data);
  const [it, setIt] = useState<Scrap | null>(null), [run, setRun] = useState<RunResult | null>(null), [busy, setBusy] = useState(false), [state, setState] = useState<"" | "saving" | "saved" | "failed">(""), [sure, setSure] = useState(false), [stage, setStage] = useState("Running");
  const live = useRef(it), timer = useRef<ReturnType<typeof setTimeout> | null>(null), dirty = useRef(false), from = useRef(list);
  live.current = it; from.current = list;
  useEffect(() => { if (list && !it) setIt(list[0] ?? fresh()); }, [list, it]);

  const save = async () => {
    if (timer.current) clearTimeout(timer.current);
    const s = live.current; if (!dirty.current || !s) return;
    dirty.current = false; setState("saving");
    const r = await fetch("/api/code/scratch", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(s), keepalive: s.code.length < 50_000 }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { setState("saved"); setMine([r.data as Scrap, ...(from.current ?? []).filter((x) => x.id !== s.id)]); } else { dirty.current = true; setState("failed"); }
  };
  const put = useRef(save); put.current = save;
  useEffect(() => { const f = () => void put.current(); window.addEventListener("pagehide", f); return () => { window.removeEventListener("pagehide", f); f(); }; }, []);
  const edit = (by: Partial<Scrap>) => { setIt((s) => (s ? { ...s, ...by } : s)); dirty.current = true; setState(""); if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(() => void put.current(), 900); };
  const open = (s: Scrap) => { void save(); setIt(s); setRun(null); setSure(false); setState(""); };
  const go = async () => { if (!it || busy || !it.code.trim()) return; setBusy(true); setStage("Running"); setRun(null); setRun(await runCode(it.lang, it.code, it.stdin, setStage)); setBusy(false); };
  const drop = async () => {
    if (!it) return;
    if (!sure) { setSure(true); setTimeout(() => setSure(false), 4000); return; }
    setSure(false); dirty.current = false; if (timer.current) clearTimeout(timer.current);
    if (it.at) { const r = await fetch(`/api/code/scratch?id=${it.id}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null); if (!r?.ok) { setState("failed"); return; } }
    const left = (list ?? []).filter((x) => x.id !== it.id); setMine(left); setIt(left[0] ?? fresh()); setRun(null); setState("");
  };

  if (!it) return <section className="k-card"><p className="k-note">{feed.failed ? "Your scratch files did not load. They are asked for again by themselves." : "Opening your scratch files"}</p></section>;
  return (
    <div className="cl-scr">
      <section className="k-card cl-files"><button className="act" onClick={() => open(fresh())}><Plus aria-hidden /> New file</button>
        <ul>{(list ?? []).map((s) => <li key={s.id}><button aria-current={s.id === it.id} onClick={() => open(s)}><b>{s.name || "Scratch"}</b><small>{LANGS.find((l) => l.key === s.lang)?.label ?? s.lang}</small></button></li>)}</ul></section>
      <section className="k-card cl-write">
        <header>
          <input className="fld cl-name" value={it.name} onChange={(e) => edit({ name: e.target.value })} placeholder="Name it" aria-label="Name" maxLength={80} />
          <select className="fld" value={it.lang} aria-label="Language" onChange={(e) => { const l = e.target.value; if (isLang(l)) edit({ lang: l, ...(Object.values(START).includes(it.code) || !it.code.trim() ? { code: START[l] } : {}) }); }}>{LANGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}</select>
          <span className="k-note" role="status">{{ "": "", saving: "Saving", saved: "Saved", failed: "Not saved" }[state]}</span>
          <button className={`act${sure ? "" : " icon"}`} onClick={() => void drop()} aria-label={sure ? undefined : "Delete this file"}>{sure ? "Delete it for good" : <Trash2 aria-hidden />}</button>
          <button className="act go" onClick={() => void go()} disabled={busy || !it.code.trim()} title="Ctrl or ⌘ and Enter">{busy ? <i className="spin-b" aria-hidden /> : <Play aria-hidden />} {busy ? stage : "Run"}</button>
        </header>
        <Editor code={it.code} lang={it.lang} label="Scratch code" onChange={(code) => edit({ code })} onRun={() => void go()} />
        <details className="cl-stdin" open={!!it.stdin || undefined}><summary>Give it something to read</summary><textarea className="fld" value={it.stdin} onChange={(e) => edit({ stdin: e.target.value })} placeholder="Whatever your program reads from standard input" aria-label="Standard input" rows={3} /></details>
        {run && <Out run={run} />}
      </section>
    </div>
  );
}
