"use client";

import { Lines } from "@/components/skeleton";
import { useCallback, useEffect, useState } from "react";
import { Box } from "@/components/page";
import { readJson } from "@/lib/share";

/**
 * Readiness from training load, not from a vibe.
 *
 * The number that matters is the acute-to-chronic workload ratio: this week's
 * load against the four-week average the body has adapted to. Sleep sits
 * beside it rather than being blended in, because "under-recovered" and
 * "ramping too fast" call for different things and averaging them hides which
 * one is true.
 */

interface Readiness {
  acute: number; chronic: number; ratio: number | null;
  band: "detraining" | "sweet-spot" | "ramping" | "danger" | "unknown";
  sleepDebt: number; nights: number; score: number | null;
  verdict: string; advice: string;
}

const BAND: Record<Readiness["band"], string> = {
  "sweet-spot": "In the sweet spot", ramping: "Ramping", danger: "Ramping too hard", detraining: "Backing off", unknown: "Not enough data",
};
/** The scale runs from half the usual load to twice it. */
const at = (ratio: number) => `${Math.max(0, Math.min(1, (ratio - 0.5) / 1.5)) * 100}%`;

export function ReadinessPanel() {
  const [r, setR] = useState<Readiness | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    const j = await readJson("/api/readiness").catch(() => null);
    if (j?.ok) setR(j.data);
    setFailed(!j?.ok);
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (!r) return (
    <Box title="Readiness" n={failed ? "not read" : undefined}>
      <p className="hlt-note">{failed ? <>Your training load could not be read. <button className="act" onClick={() => void load()}>Try again</button></> : <><Lines label="Reading your load" /></>}</p>
    </Box>
  );

  return (
    <Box title="Readiness" n={BAND[r.band]} className={`rd rd-${r.band}`}>
      <div className="rd-top">
        {r.score !== null && <b className="rd-n">{r.score}</b>}
        <div><p className="rd-say">{r.verdict}</p><p className="hlt-note">{r.advice}</p></div>
      </div>
      {r.ratio !== null && (
        <div className="rd-scale" role="img" aria-label={`This week is ${r.ratio} times your usual load. Between 0.8 and 1.3 is the sweet spot.`}>
          <i style={{ left: at(0.8), right: `calc(100% - ${at(1.3)})` }} /><u style={{ left: at(r.ratio) }} />
          <span>half</span><span>usual load</span><span>double</span>
        </div>
      )}
      <p className="hlt-note">This week {r.acute}, usually {r.chronic}. {r.nights} night{r.nights === 1 ? "" : "s"} of sleep logged{r.sleepDebt > 0 ? `, ${r.sleepDebt}h short` : ""}.</p>
    </Box>
  );
}
