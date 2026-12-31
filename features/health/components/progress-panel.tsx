"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { readJson } from "@/lib/share";

/**
 * Whether the numbers are going up.
 *
 * Volume and session counts describe how much you did. Over months the only
 * question that matters is whether it is working, and on which lifts it is
 * not — which needs the first session compared against the latest, per lift,
 * not a total.
 */

interface Lift {
  name: string;
  sessions: number;
  bestKg: number | null;
  latestKg: number | null;
  changeKg: number | null;
  changePct: number | null;
  e1rm: number | null;
  trend: "up" | "flat" | "down" | "new";
  daysSince: number;
}
interface Record_ {
  lift: string; kg: number; at: string; previousKg: number | null; daysAgo: number;
}
interface Suggestion {
  focus: string[];
  reason: string;
  targets: { lift: string; lastKg: number | null; suggestKg: number | null; note: string }[];
}
interface Progress {
  suggestion: Suggestion | null;
  records: Record_[];
  lifts: Lift[];
  weeklyVolume: { week: string; volumeKg: number; sessions: number }[];
  neglected: Lift[];
  notes: string[];
}

const WINDOWS = [60, 120, 365];

const tonnes = (kg: number) => (kg >= 1000 ? `${(kg / 1000).toFixed(1)}t` : `${kg}kg`);

export function ProgressPanel() {
  const [days, setDays] = useState(120);
  const [p, setP] = useState<Progress | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (d: number) => {
    setLoading(true);
    const j = await readJson(`/api/health/progress?days=${d}`).catch(() => null);
    setP(j?.ok ? (j.data as Progress) : null);
    setFailed(!j?.ok);
    setLoading(false);
  }, []);
  useEffect(() => { void load(days); }, [load, days]);

  const weeks = p?.weeklyVolume ?? [];
  const peak = Math.max(1, ...weeks.map((w) => w.volumeKg));

  return (
    <section className="pg-box">
      <div className="hlt-bar-h">
        <h2>Getting stronger</h2>
        <div className="pick">{WINDOWS.map((w) => <button key={w} aria-pressed={days === w} onClick={() => setDays(w)}>{w === 365 ? "a year" : `${w} days`}</button>)}</div>
      </div>
      {!p && <p className="hlt-note">{loading ? <><Lines label="Comparing your sessions" /></> : failed && <>Your lifts could not be read. <button className="act" onClick={() => void load(days)}>Try again</button></>}</p>}
      {p?.lifts.length === 0 && <p className="hlt-note">No lifts in this window. This fills itself in from the sessions in Training.</p>}
      {p && p.lifts.length > 0 && (
        <>
          {weeks.length > 1 && (
            <figure className="hlt-weeks">
              <div>{weeks.map((w) => <i key={w.week} title={`Week of ${w.week}: ${tonnes(w.volumeKg)} in ${w.sessions} session${w.sessions === 1 ? "" : "s"}`} style={{ height: `${Math.max(2, (w.volumeKg / peak) * 100)}%` }} />)}</div>
              <figcaption><span>Weight moved each week since {weeks[0]?.week}</span><span>most {tonnes(peak)}</span></figcaption>
            </figure>
          )}
          {p.suggestion && (
            <>
              <h3 className="hlt-sub">Next session</h3>
              <p className="hlt-note">{p.suggestion.reason}</p>
              <table className="hlt-tab"><tbody>{p.suggestion.targets.map((t) => <tr key={t.lift}><td>{t.lift}</td><td>{t.note}</td><td className="n hi">{t.suggestKg != null ? `${t.suggestKg} kg` : "bodyweight"}</td></tr>)}</tbody></table>
            </>
          )}
          {p.records.length > 0 && (
            <>
              <h3 className="hlt-sub">Personal bests</h3>
              <table className="hlt-tab"><tbody>{p.records.slice(0, 5).map((r) => <tr key={`${r.lift}-${r.at}`}><td>{r.lift}</td><td className="n">{r.previousKg != null ? `was ${r.previousKg} kg` : ""}</td><td className="n hi">{r.kg} kg</td><td className="n">{r.daysAgo === 0 ? "today" : `${r.daysAgo}d ago`}</td></tr>)}</tbody></table>
            </>
          )}
          <h3 className="hlt-sub">First session to latest</h3>
          <table className="hlt-tab">
            <tbody>
              {p.lifts.slice(0, 10).map((l) => (
                <tr key={l.name}>
                  <td>{l.name}</td><td className="n">{l.sessions} times</td>
                  <td className="n" title={l.e1rm ? `About ${l.e1rm} kg for a single, if those were sets of 8` : undefined}>{l.bestKg != null ? `${l.bestKg} kg` : "bodyweight"}</td>
                  <td className={`n ${l.trend}`}>{l.changeKg == null || l.trend === "new" ? "new" : `${l.changeKg > 0 ? "+" : ""}${l.changeKg} kg`}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {p.notes.map((n) => <p key={n} className="hlt-note">{n}</p>)}
          <p className="hlt-note">Compares the heaviest set of the first session with the latest one.</p>
        </>
      )}
    </section>
  );
}
