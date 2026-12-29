"use client";

import { useEffect, useState } from "react";
import { Play, Plus, Square, X } from "lucide-react";
import { useFeed } from "@/lib/feed";
import { sayLeft, useFocus } from "./use-focus";
import "./focus.css";

/** Milliseconds left, and nought when nothing runs. */
export function useLeft(): number {
  const ends = useFocus((s) => s.run?.ends ?? 0), [now, setNow] = useState(0);
  useEffect(() => {
    if (!ends) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [ends]);
  return ends && now ? Math.max(0, ends - now) : 0;
}

/** Watches the end from every page. Draws nothing. */
export function FocusHost() {
  const { wake, finish } = useFocus.getState(), ends = useFocus((s) => s.run?.ends ?? 0);
  useEffect(() => { wake(); window.addEventListener("storage", wake); return () => window.removeEventListener("storage", wake); }, [wake]);
  useEffect(() => {
    if (!ends) return;
    const check = () => { if (Date.now() >= ends) finish(); };
    check();
    const t = setInterval(check, 500);
    return () => clearInterval(t);
  }, [ends, finish]);
  return null;
}

/** The time left, in the bar over every page. */
export function FocusChip() {
  const run = useFocus((s) => s.run), left = useLeft();
  if (!run) return null;
  return (
    <span className="fcs-chip">
      <i style={{ transform: `scaleX(${1 - left / (run.mins * 60_000)})` }} aria-hidden />
      <b role="timer" aria-label="Focus time left">{sayLeft(left)}</b>{run.name && <span>{run.name}</span>}
      <button onClick={() => useFocus.getState().stop()} aria-label="Stop, and log what is done" title="Stop, and log what is done"><X aria-hidden /></button>
    </span>
  );
}

const R = 46, LONG = 2 * Math.PI * R;
export function FocusDial() {
  const { run, said } = useFocus(), left = useLeft(), { start, stop, more } = useFocus.getState();
  const list = useFeed<{ subjects: { id: string; name: string }[] }>("/api/study", { everyMs: 10 * 60_000, scopes: ["study"] }).data?.subjects ?? [];
  const [mins, setMins] = useState(25), [subject, setSubject] = useState("");
  const done = run ? 1 - left / (run.mins * 60_000) : 0;
  return (
    <div className="fcs">
      <div className="fcs-dial">
        <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r={R} /><circle className="on" cx="50" cy="50" r={R} strokeDasharray={LONG} strokeDashoffset={LONG * (1 - done)} /></svg>
        <b role="timer">{run ? sayLeft(left) : mins}</b>{!run && <small>min</small>}
      </div>
      <div className="fcs-set">
        {run ? <p className="k-note">{run.name || "Not logged to a subject"}</p> : (
          <>
            <div className="pick" role="group" aria-label="How long">{[25, 50, 90].map((n) => <button key={n} aria-pressed={mins === n} onClick={() => setMins(n)}>{n}</button>)}</div>
            {list.length > 0 && <select className="fld" value={subject} onChange={(e) => setSubject(e.target.value)} aria-label="Log it to"><option value="">Not logged</option>{list.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>}
          </>
        )}
        <div className="fcs-go">
          {run ? <><button className="act" onClick={() => stop()}><Square aria-hidden /> Stop</button><button className="act" onClick={() => more(5)}><Plus aria-hidden /> 5 min</button></>
            : <button className="act go" onClick={() => start(mins, subject, list.find((x) => x.id === subject)?.name)}><Play aria-hidden /> Start</button>}
        </div>
        {said && !run && <p className="k-note" role="status">{said}</p>}
      </div>
    </div>
  );
}
