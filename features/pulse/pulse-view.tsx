"use client";

import { useKept } from "@/lib/feed";
/**
 * Is it running, and if not, what do I press.
 *
 * One picture and two lists. The outer ring is the things SAGE leans on and
 * the inner one is its jobs. Then each of those things, with what is lost while
 * it is down and the way to fix it, and every job with when it last ran, what
 * it said, and a button to run it now.
 *
 * Broken things sort to the top and are the only red on the page. A wall of
 * green ticks teaches you to stop reading, so what is fine is grey.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Play, RefreshCw } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Rings, type Lit } from "@/components/rings";
import { Standby } from "@/components/standby";
import { useLive } from "@/lib/live";
import { agoShort, everyShort } from "@/lib/ago";
import type { Pulse } from "@/core/ops/pulse-read";
import type { JobLine, PulseLine } from "@/core/ops/pulse";
import { sharePulse } from "./use-pulse";
import "./pulse.css";

const RANK: Record<PulseLine["state"], number> = { down: 0, watch: 1, ok: 2, off: 3 };
const SAYS: Record<PulseLine["state"], string> = { down: "Down", watch: "Needs a look", ok: "Fine", off: "Not in use" };

const LIT: Record<PulseLine["state"], Lit> = { down: "down", watch: "wait", ok: "on", off: "none" };
const JOB_LIT: Record<JobLine["state"], Lit> = { ok: "on", running: "wait", skipped: "dim", failed: "down", late: "wait", never: "none" };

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
  useKept("/api/pulse", (j: { ok?: boolean; data: Pulse }) => { if (j.ok) { setPulse(j.data); setNow(Date.now()); } });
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
      <div className="pg">
        <PageHead title={problem ? "The database isn't answering" : "Checking everything"} />
        <Standby sight="gyro" title={problem ? "Nothing here can be trusted yet" : "One moment"} actions={problem && <button className="act go" onClick={() => void load()}><RefreshCw aria-hidden /> Try again</button>}>
          {problem ?? "Asking each thing SAGE leans on whether it is up."}
        </Standby>
      </div>
    );
  }

  const lines = [...pulse.lines].sort((a, b) => RANK[a.state] - RANK[b.state]);
  const find = (key: string) => pulse.lines.find((l) => l.key === key);
  const clock = find("clock"), backup = find("backup");
  const down = lines.filter((l) => l.state === "down").length;
  const late = pulse.jobs.filter((j) => j.state === "late" || j.state === "failed").length;
  const again = async () => { setBusy("check"); await load(); if (mounted.current) setBusy(null); };

  return (
    <div className="pg pls">
      <PageHead title={pulse.headline} facts={[problem ? "Lost contact, so this is the last reading" : `Checked ${agoShort(pulse.at, now)}`, late > 0 && `${late} ${late === 1 ? "job is" : "jobs are"} behind`]}>
        <button className="act" onClick={() => void again()} disabled={busy !== null}>{busy === "check" ? <i className="spin-b" /> : <RefreshCw aria-hidden />} Check again</button>
      </PageHead>

      <div className="pls-page">
        <div className="pg-stack">
          <Box title="At a glance" n="systems, then jobs">
            <Rings label={`${down} of ${lines.length} systems down, ${late} of ${pulse.jobs.length} jobs behind`} rings={[pulse.lines.map((l) => LIT[l.state]), pulse.jobs.map((j) => JOB_LIT[j.state])]}>
              <b className={down ? "pls-bad" : undefined}>{down || lines.filter((l) => l.state === "ok").length}</b><span>{down ? "down" : "up"}</span>
            </Rings>
          </Box>

          {clock && clock.state !== "ok" && (
            <section className="pg-box pls-help" id="clock">
              <h2>Starting the clock</h2>
              <p>
                The free plan runs SAGE twice a day. Something outside has to knock once a minute, and your
                Supabase project can do it for nothing.
              </p>
              <ol>
                <li>Open <code>ops/supabase-clock/clock.sql</code> in the repo and fill in the two values at the top.</li>
                <li>Paste it into Supabase, SQL Editor, and run it.</li>
                <li>Come back here. It turns to Running within two minutes.</li>
              </ol>
            </section>
          )}

          {backup && (
            <section className="pg-box pls-help" id="backup">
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
                  <div className="pls-acts">
                    <button className="act" disabled={busy !== null} onClick={() => void run("backup")}>{busy === "backup" && <i className="spin-b" />} Back up now</button>
                    <button className="act" disabled={busy !== null} onClick={() => void drill()}>{busy === "drill" && <i className="spin-b" />} Test the last one</button>
                  </div>
                  {said && (said.job === "drill" || said.job === "backup") && (
                    <p className={said.ok ? "pls-said" : "pls-said pls-bad"} role="status">{said.text}</p>
                  )}
                </>
              )}
            </section>
          )}
        </div>

        <Box title="What SAGE leans on" n={`${lines.length} things`}>
          {lines.map((l) => (
            <article key={l.key} className={`pls-line ${l.state}`}>
              <span className="pls-mark" role="img" aria-label={SAYS[l.state]} />
              <h3>{l.label}</h3>
              <strong>{l.value}</strong>
              <p>{l.detail}</p>
              {l.fix && <a className="act" href={l.fix.href}>{l.fix.label}</a>}
            </article>
          ))}
        </Box>

        <section className="pg-box pls-jobs" id="jobs" aria-label="Jobs">
          <div className="pg-box-h"><h2>Jobs</h2><span>{pulse.jobs.length} on the schedule</span></div>
          <ul>
            {pulse.jobs.map((j) => (
              <li key={j.name} className={j.state}>
                <span className="pls-job">{j.label}</span>
                <span className="pls-every">{everyShort(j.everyMin)}</span>
                <span className="pls-at">{agoShort(j.at, now)}</span>
                <span className="pls-note" title={j.note ?? undefined}>
                  {said?.job === j.name ? said.text : j.state === "ok" ? j.note ?? "ok" : j.note ? `${JOB_SAYS[j.state]}: ${j.note}` : JOB_SAYS[j.state]}
                </span>
                <button className="pls-run" disabled={busy !== null} onClick={() => void run(j.name)} aria-label={`Run now: ${j.label}`} title="Run now">
                  {busy === j.name ? <i className="spin-b" /> : <Play strokeWidth={1.75} aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
