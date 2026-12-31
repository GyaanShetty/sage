"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, RefreshCw } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Reactor } from "@/components/reactor";
import { asArray } from "@/lib/as-array";
import { TZ } from "@/lib/config";
import { useLive } from "@/lib/live";
import { useKept } from "@/lib/feed";
import { readJson } from "@/lib/share";
import "./sitrep.css";

/**
 * Where things stand, live.
 *
 * Every number here is already true on some other page. What this is for is
 * reading all of them at once, so "where do things stand" stops meaning "open
 * six pages and do the joining yourself".
 *
 * Two clocks. The countdown ticks every second here, because it needs no server
 * and one that jumps in twenty-second steps looks broken. The rest is polled,
 * and not at all while nobody is looking.
 */

type Level = "ok" | "watch" | "alert";
interface Line { key: string; label: string; value: string; detail?: string; level: Level; href?: string }
interface Sitrep { at: string; nextEventAt: string | null; nextEventTitle: string | null; lines: Line[]; alerts: Line[] }
interface NightItem { kind: string; title: string; body: string; href?: string }
interface NightReport { greeting: string; items: NightItem[] }
interface Anomaly { key: string; detail: string; z: number; n: number; direction: "up" | "down" }

const POLL_MS = 20_000;

/** "2h 14m", "6m 03s": seconds appear only when they matter. */
function countdown(ms: number): string {
  if (ms <= 0) return "now";
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  if (h >= 48) return `${Math.floor(h / 24)}d ${h % 24}h`;
  if (h > 0) return `${h}h ${m}m`;
  return m >= 10 ? `${m}m` : `${m}m ${String(s % 60).padStart(2, "0")}s`;
}

const RANK: Record<Level, number> = { alert: 0, watch: 1, ok: 2 };

export function SitrepView() {
  const [sitrep, setSitrep] = useState<Sitrep | null>(null);
  const [night, setNight] = useState<NightReport | null>(null);
  const [odd, setOdd] = useState<Anomaly[]>([]);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [beat, setBeat] = useState(0);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const show = (j: any) => {
    if (!j?.ok) return;
    setSitrep(j.data.sitrep); setNight(j.data.night ?? null); setOdd(asArray(j.data.anomalies)); setBeat((n) => n + 1);
  };
  const load = async () => {
    setBusy(true);
    const j = await readJson("/api/sitrep/live").catch(() => null);
    setBusy(false);
    show(j);
  };
  useKept("/api/sitrep/live", show);
  useLive(load, { everyMs: POLL_MS });

  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const lines = [...(sitrep?.lines ?? [])].sort((a, b) => RANK[a.level] - RANK[b.level]);
  const needs = sitrep?.alerts.length ?? 0;
  const left = sitrep?.nextEventAt && now ? new Date(sitrep.nextEventAt).getTime() - now : null;
  const stale = sitrep && now ? now - new Date(sitrep.at).getTime() > POLL_MS * 3 : false;

  return (
    <div className="pg sr">
      <PageHead
        title={!sitrep ? "Reading the board" : needs ? `${needs} ${needs === 1 ? "thing needs" : "things need"} you` : "All steady"}
        facts={[sitrep && `${stale ? "Last read" : "Read"} at ${new Date(sitrep.at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: TZ })}`, stale && "Not updating"]}
      >
        <button onClick={() => void load()} className="act" disabled={busy}>{busy ? <i className="spin-b" /> : <RefreshCw aria-hidden />} Read again</button>
      </PageHead>

      <div className="sr-top">
        <div className="sr-core">
          <Reactor level={sitrep ? Math.min(0.9, 0.2 + needs * 0.25) : 0.1} kick={beat} />
          <div><b>{sitrep ? needs : <i className="spin-b" />}</b><span>{needs === 1 ? "needs you" : "need you"}</span></div>
        </div>
        <div className="sr-next">
          <span>{sitrep?.nextEventTitle ? "Next" : "Nothing booked ahead"}</span>
          <b data-soon={left !== null && left <= 20 * 60_000 ? "" : undefined}>{left === null ? "Clear" : countdown(left)}</b>
          {sitrep?.nextEventTitle ? <p>{sitrep.nextEventTitle}</p> : <Link href="/calendar" className="act">Open the calendar</Link>}
        </div>
        <div className="sr-need">
          {sitrep && !needs && <p>Nothing is late, broken or waiting.</p>}
          {sitrep?.alerts.map((a) => {
            const said = <><b>{a.label}</b><span>{a.value}{a.detail ? `, ${a.detail}` : ""}</span></>;
            return a.href ? <Link key={a.key} href={a.href}>{said}</Link> : <div key={a.key}>{said}</div>;
          })}
        </div>
      </div>

      <div className="sr-grid">
        {!sitrep && Array.from({ length: 6 }, (_, i) => <div key={i} className="sr-cell" />)}
        {lines.map((l) => {
          const said = <><span>{l.label}</span><b>{l.value}</b>{l.detail && <p>{l.detail}</p>}</>;
          return l.href ? <Link key={l.key} href={l.href} className={`sr-cell ${l.level}`}>{said}</Link> : <div key={l.key} className={`sr-cell ${l.level}`}>{said}</div>;
        })}
      </div>

      {(odd.length > 0 || night) && (
        <div className={odd.length > 0 && night ? "pg-half" : "pg-stack"}>
          {/* Not past a limit, only unlike you. "Unusual" and "wrong" are
              different claims, so they are not on the same list. */}
          {odd.length > 0 && (
            <Box title="Unusual for you" n="how far from normal">
              {odd.map((a) => (
                <div key={a.key} className="sr-odd">
                  {a.direction === "up" ? <ArrowUp aria-label="Higher" /> : <ArrowDown aria-label="Lower" />}
                  <span>{a.detail}</span>
                  <i title={`${Math.abs(a.z).toFixed(1)} standard deviations from your last ${a.n} days`} style={{ ["--z" as string]: Math.min(1, Math.abs(a.z) / 5) }} />
                </div>
              ))}
            </Box>
          )}
          {night && (
            <Box title="While you slept" n={night.items.length || null}>
              <p className="sr-greeting">{night.greeting}</p>
              {night.items.map((item, i) => (
                <div key={i} className="sr-night"><span>{item.kind}</span><div><b>{item.title}</b>{item.body && <p>{item.body}</p>}</div></div>
              ))}
            </Box>
          )}
        </div>
      )}
    </div>
  );
}
