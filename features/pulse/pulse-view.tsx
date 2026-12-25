"use client";

/**
 * Is it running, and if not, what do I press.
 *
 * Two lists. On the left, the things SAGE leans on — the clock, the sign-ins,
 * the backup, the AI keys — each with the sentence about what is lost while it
 * is down and the way to fix it. On the right, every scheduled job with when
 * it last ran, what it said, and a button to run it now.
 *
 * Broken things sort to the top and are the only red on the page. A wall of
 * green ticks teaches you to stop reading, so what is fine is grey.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2, Play, RefreshCw } from "lucide-react";
import { useLive } from "@/lib/live";
import { agoShort, everyShort } from "@/lib/ago";
import type { Pulse } from "@/core/ops/pulse-read";
import type { JobLine, PulseLine } from "@/core/ops/pulse";
import { sharePulse } from "./use-pulse";
import "./pulse.css";

const RANK: Record<PulseLine["state"], number> = { down: 0, watch: 1, ok: 2, off: 3 };
const SAYS: Record<PulseLine["state"], string> = { down: "Down", watch: "Needs a look", ok: "Fine", off: "Not in use" };

const JOB_SAYS: Record<JobLine["state"], string> = {
  ok: "ok", running: "running", skipped: "nothing to do", failed: "failed", late: "overdue", never: "not yet",
};

export function PulseView() {
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [said, setSaid] = useState<{ job: string; ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(0);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const load = useCallback(async () => {
    const j = await fetch("/api/pulse", { cache: "no-store", signal: AbortSignal.timeout(15_000) })
      .then((r) => r.json())
      .catch(() => ({ ok: false, error: "It didn't answer in fifteen seconds." }));
    if (!mounted.current) return;
    setNow(Date.now());
    if (j.ok) { setPulse(j.data as Pulse); setProblem(null); sharePulse(j.data as Pulse); }
    else setProblem(j.error ?? "It didn't answer.");
  }, []);
  useLive(load, { everyMs: 60_000 });

  // The buttons in the notes link here by hash, and the note only exists once
  // the reading has come back — too late for the browser's own jump.
  const jumped = useRef(false);
  useEffect(() => {
    if (!pulse || jumped.current || !window.location.hash) return;
    jumped.current = true;
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView({ block: "start" });
  }, [pulse]);

  const act = async (key: string, body: Record<string, unknown>, tell: (data: Record<string, unknown>) => string) => {
    setBusy(key); setSaid(null);
    const j = await fetch("/api/pulse", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify(body), signal: AbortSignal.timeout(65_000),
    }).then((r) => r.json()).catch(() => ({ ok: false, error: "It didn't come back within a minute." }));
    if (!mounted.current) return;
    const good = j.ok && j.data?.state !== "failed" && j.data?.ok !== false;
    setSaid({ job: key, ok: good, text: j.ok ? tell(j.data) : j.error });
    setBusy(null);
    void load();
  };

  const run = (job: string) => act(job, { action: "run", job }, (d) =>
    d.state === "failed" ? String(d.note ?? "It failed.") : String(d.note ?? (d.state === "skipped" ? "Nothing to do." : "Done.")));
  const drill = () => act("drill", { action: "drill" }, (d) => {
    const problems = d.problems as string[];
    return problems.length ? problems.slice(0, 3).join(" ") : `${Number(d.rows).toLocaleString("en-IN")} rows, all of them restorable.`;
  });

  if (!pulse) {
    return (
      <div className="pu">
        <p className={problem ? "pu-quiet bad" : "pu-quiet"} role="status">
          {problem ? `The database isn't answering, so nothing here can be trusted. ${problem}` : "Checking…"}
        </p>
        {problem && <button className="pu-btn" onClick={() => void load()}><RefreshCw size={12} /> Try again</button>}
      </div>
    );
  }

  const lines = [...pulse.lines].sort((a, b) => RANK[a.state] - RANK[b.state]);
  const find = (key: string) => pulse.lines.find((l) => l.key === key);
  const clock = find("clock"), backup = find("backup");

  return (
    <div className="pu">
      <header className="pu-top">
        <h1 className={pulse.state}>{pulse.headline}</h1>
        <span className="pu-when" suppressHydrationWarning>
          {problem ? "Lost contact — showing the last reading" : `Checked ${agoShort(pulse.at, now)}`}
        </span>
      </header>

      <section className="pu-systems" aria-label="Systems">
        {lines.map((l) => (
          <article key={l.key} className={`pu-line ${l.state}`}>
            <span className="pu-mark" role="img" aria-label={SAYS[l.state]} />
            <h2>{l.label}</h2>
            <strong>{l.value}</strong>
            <p>{l.detail}</p>
            {l.fix && <a className="pu-fix" href={l.fix.href}>{l.fix.label}</a>}
          </article>
        ))}
      </section>

      <section className="pu-jobs" id="jobs" aria-label="Jobs">
        <div className="pu-hd"><h2>Jobs</h2><span>{pulse.jobs.length} on the schedule</span></div>
        <ul>
          {pulse.jobs.map((j) => (
            <li key={j.name} className={j.state}>
              <span className="pu-job">{j.label}</span>
              <span className="pu-every">{everyShort(j.everyMin)}</span>
              <span className="pu-at">{agoShort(j.at, now)}</span>
              <span className="pu-note" title={j.note ?? undefined}>
                {said?.job === j.name ? said.text : j.state === "ok" ? j.note ?? "ok" : j.note ? `${JOB_SAYS[j.state]}: ${j.note}` : JOB_SAYS[j.state]}
              </span>
              <button
                className="pu-run" disabled={busy !== null} onClick={() => void run(j.name)}
                aria-label={`Run now: ${j.label}`} title="Run now"
              >
                {busy === j.name ? <Loader2 size={13} className="pu-spin" /> : <Play size={12} strokeWidth={1.75} />}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {clock && clock.state !== "ok" && (
        <section className="pu-help" id="clock">
          <h2>Starting the clock</h2>
          <p>
            The free plan runs SAGE twice a day. Something outside has to knock once a minute, and your
            Supabase project can do it for nothing.
          </p>
          <ol>
            <li>Open <code>ops/supabase-clock/clock.sql</code> in the repo and fill in the two values at the top.</li>
            <li>Paste it into Supabase → SQL Editor and run it.</li>
            <li>Come back here. It turns to Running within two minutes.</li>
          </ol>
        </section>
      )}

      {backup && (
        <section className="pu-help" id="backup">
          <h2>{backup.value === "Off" ? "Turning backups on" : "Backups"}</h2>
          {backup.value === "Off" ? (
            <>
              <p>Every table, once a night, into a private GitHub repo you own. API keys are left out.</p>
              <ol>
                <li>Make a private repo for it.</li>
                <li>Make a fine-grained GitHub token with Contents: read and write on that repo.</li>
                <li>Set <code>BACKUP_REPO</code> to <code>owner/repo</code> and <code>GITHUB_TOKEN</code> in Vercel, then redeploy.</li>
              </ol>
            </>
          ) : (
            <>
              <p>
                The test downloads the newest file and checks it the way a restore would: every table there, every
                count right, nothing pointing at a row that isn&apos;t in it.
              </p>
              <div className="pu-acts">
                <button className="pu-btn" disabled={busy !== null} onClick={() => void run("backup")}>
                  {busy === "backup" && <Loader2 size={12} className="pu-spin" />} Back up now
                </button>
                <button className="pu-btn" disabled={busy !== null} onClick={() => void drill()}>
                  {busy === "drill" && <Loader2 size={12} className="pu-spin" />} Test the last one
                </button>
              </div>
              {said && (said.job === "drill" || said.job === "backup") && (
                <p className={said.ok ? "pu-said" : "pu-said bad"} role="status">{said.text}</p>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}
