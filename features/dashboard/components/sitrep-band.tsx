"use client";

import { useState } from "react";
import { Empty, Pane } from "@/components/pane";
import { asArray } from "@/lib/as-array";
import { useLive } from "@/lib/live";

interface Alert { level: "info" | "warn" | "high"; icon: string; text: string }

const RANK: Record<Alert["level"], number> = { high: 0, warn: 1, info: 2 };
const WORD: Record<Alert["level"], string> = { high: "high", warn: "soon", info: "note" };

/**
 * What needs an answer, worst first.
 *
 * Alphabetical inside a tier, so the order holds still between refreshes, and
 * the tier is always a word as well as a colour. Nothing to report is a
 * report: an all-clear that looks like a pane that failed teaches you to
 * distrust the pane.
 */
export function SitrepBand() {
  const [alerts, setAlerts] = useState<Alert[] | null>(null);
  const [read, setRead] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useLive(async () => {
    try {
      const r = await fetch("/api/sitrep");
      const j = await r.json();
      if (!r.ok) throw new Error();
      setAlerts(asArray(j.data)); setRead(typeof j.read === "string" ? j.read : null); setFailed(false);
    } catch { setFailed(true); }
  }, { everyMs: 30_000 });

  const high = alerts?.filter((a) => a.level === "high").length ?? 0;
  return (
    <Pane title="Sitrep" alert={high ? "danger" : undefined} status={!alerts ? (failed ? "no answer" : "reading") : !alerts.length ? "clear" : high ? `${high} need you` : `${alerts.length} to know`}>
      {read && <p className="sitrep-read">{read}</p>}
      {alerts?.length === 0 && <Empty reason="Nothing late, close or broken" />}
      {failed && !alerts && <Empty reason="The sitrep did not answer. It tries again in half a minute." />}
      {[...(alerts ?? [])].sort((a, b) => RANK[a.level] - RANK[b.level] || a.text.localeCompare(b.text)).map((a) => (
        <div className={`sr-row ${a.level}`} key={a.text}>
          <span className="sr-tier">{WORD[a.level]}</span>
          <span className="sr-tx">{a.text}</span>
        </div>
      ))}
    </Pane>
  );
}
