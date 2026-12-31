"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { readJson } from "@/lib/share";

interface Summary {
  workouts: number;
  totalVolumeKg: number;
  totalMinutes: number;
  perWeek: number;
  topExercises: { name: string; sets: number; bestKg: number | null }[];
  lastAt: string | null;
}

const WINDOWS = [30, 90, 180];

/** Tonnes read better than five-digit kilogram counts once volume gets real —
 *  "610t" lands, "609,966 kg" does not. */
function volume(kg: number): string {
  if (kg >= 100_000) return `${(kg / 1000).toFixed(0)}t`;
  if (kg >= 10_000) return `${(kg / 1000).toFixed(1)}t`;
  return `${kg.toLocaleString("en-IN")}kg`;
}

export function TrainingPanel() {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<Summary | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [failed, setFailed] = useState(false);

  const load = useCallback(async (d: number) => {
    const j = await readJson(`/api/health/hevy?days=${d}`).catch(() => null);
    setData(j?.ok ? j.data : null);
    setFailed(!j?.ok);
  }, []);
  useEffect(() => { void load(days); }, [load, days]);

  const upload = async (file: File) => {
    setBusy(true); setNote(null);
    const body = new FormData();
    body.append("file", file);
    const j = await fetch("/api/health/hevy", { method: "POST", body }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    setNote(
      j?.ok
        ? `${j.data.parsed} workouts read, ${j.data.added} new, ${j.data.updated} updated.`
        : j?.error ?? "That import failed.",
    );
    await load(days);
  };

  const sync = async () => {
    setBusy(true); setNote(null);
    const j = await fetch("/api/health/hevy", { method: "POST" }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    setNote(j?.ok ? `Synced, ${j.data.added} new, ${j.data.updated} updated.` : j?.error ?? "Sync failed.");
    await load(days);
  };

  const since = data?.lastAt ? Math.floor((Date.now() - new Date(data.lastAt).getTime()) / 86_400_000) : null;
  return (
    <section className="pg-box">
      <div className="hlt-bar-h">
        <h2>Training</h2>
        <div className="pick">{WINDOWS.map((w) => <button key={w} aria-pressed={days === w} onClick={() => setDays(w)}>{w} days</button>)}</div>
        <input
          ref={fileRef} type="file" accept=".csv,text/csv" className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";     // same file twice must still fire
            if (f) void upload(f);
          }}
        />
        <button className="act" onClick={() => fileRef.current?.click()} disabled={busy} title="Hevy, Settings, Export data">{busy ? <i className="spin-b" /> : <Upload aria-hidden />} Hevy file</button>
        <button className="act" onClick={sync} disabled={busy} title="Needs HEVY_API_KEY">Sync</button>
      </div>
      {note && <p className="hlt-note" role="status">{note}</p>}
      {!data && <p className="hlt-note">{failed ? <>Your training could not be read. <button className="act" onClick={() => void load(days)}>Try again</button></> : <><Lines label="Reading your sessions" /></>}</p>}
      {data?.workouts === 0 && <p className="hlt-note">No lifting in this window. Export your data from Hevy and add the file here, or set HEVY_API_KEY and it syncs by itself.</p>}
      {data && data.workouts > 0 && (
        <>
          <dl className="hlt-figs">
            <div><dd>{data.workouts}</dd><dt>sessions, {data.perWeek} a week</dt></div>
            <div><dd>{volume(data.totalVolumeKg)}</dd><dt>moved</dt></div>
            <div><dd>{Math.round(data.totalMinutes / 60)}h</dd><dt>training</dt></div>
            <div><dd>{since === null ? "–" : since === 0 ? "today" : `${since}d`}</dd><dt>{since ? "since the last one" : "last one"}</dt></div>
          </dl>
          <table className="hlt-tab">
            <thead><tr><th>Most trained</th><th className="n">Sets</th><th className="n">Best</th></tr></thead>
            <tbody>{data.topExercises.map((e) => <tr key={e.name}><td>{e.name}</td><td className="n">{e.sets}</td><td className="n hi">{e.bestKg != null ? `${e.bestKg} kg` : "bodyweight"}</td></tr>)}</tbody>
          </table>
        </>
      )}
    </section>
  );
}
