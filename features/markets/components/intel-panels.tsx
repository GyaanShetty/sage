"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import { Network, RefreshCw } from "lucide-react";
import { Box } from "@/components/page";
import { arcPath } from "./dial";

/**
 * A request that is allowed to give up.
 *
 * Most of these end in a model call, and one that ran past the platform's limit
 * left its panel loading for the rest of the session: not failed, not empty,
 * just waiting, which is the one state a panel cannot get out of by itself.
 */
async function within<T>(url: string, ms = 25_000): Promise<T | null> {
  try { return (await (await fetch(url, { signal: AbortSignal.timeout(ms) })).json()) as T; } catch { return null; }
}

const Wait = ({ children }: { children?: React.ReactNode }) => <p className="mkp-quiet"><i className="spin-b" /> {children}</p>;
const bare = (s: string) => s.replace(/\.(NS|BO)$/, "");

/* ── the day, written up ──────────────────────────────────────────────────── */

export function Read({ symbols }: { symbols: string[] | null }) {
  const [text, setText] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async (again: boolean) => {
    if (!symbols) return;
    setBusy(true);
    const j = await within<{ data?: { narrative?: string } }>(`/api/market/narrative${again ? "?refresh=1" : ""}`);
    let said = j?.data?.narrative ?? null;
    // The desk files its own twice a day. It is the same job from a different
    // angle, so it stands in when there is no read rather than beside it.
    if (!said) said = (await within<{ data?: string }>(`/api/market/analysis?symbols=${encodeURIComponent(symbols.join(","))}`))?.data ?? null;
    setBusy(false);
    setFailed(!said);
    if (said) setText(said);
    // The list of symbols is not a reason to spend another model call.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!symbols]);
  useEffect(() => { void load(false); }, [load]);

  return (
    <Box title="Today's read" n={<button className="mkp-again" onClick={() => void load(true)} disabled={busy} aria-label="Write it again" title="Write it again">{busy ? <i className="spin-b" /> : <RefreshCw aria-hidden />}</button>}>
      {busy && !text && <Wait>Reading the tape. This one takes a moment.</Wait>}
      {text && <div className="mkp-prose">{text.split(/\n{2,}/).map((p, i) => <p key={i}>{p}</p>)}</div>}
      {!busy && failed && <p className="mkp-quiet">{text ? "That was the last one. A new one could not be written." : "No read today. The model is not answering; Settings shows which keys are left."}</p>}
    </Box>
  );
}

/* ── fear and greed ───────────────────────────────────────────────────────── */

interface Sentiment { value: number; label: string; delta: number; history: { at: string; value: number }[] }

export function Mood() {
  const [s, setS] = useState<Sentiment | null | "down">(null);
  useEffect(() => { void within<{ data?: Sentiment }>("/api/market/sentiment").then((j) => setS(j?.data ?? "down")); }, []);
  const N = 30, lit = s && s !== "down" ? Math.round((s.value / 100) * N) : 0;
  return (
    <Box title="Fear and greed">
      {!s && <Wait />}
      {s === "down" && <p className="mkp-quiet">The sentiment feed is not answering.</p>}
      {s && s !== "down" && (
        <div className="mkp-mood">
          <svg viewBox="0 0 120 66" role="img" aria-label={`${s.value} out of 100, ${s.label}`}>
            {Array.from({ length: N }, (_, i) => <path key={i} d={arcPath(60, 62, 44, 56, i / N, (i + 0.62) / N)} className={i < lit ? "on" : ""} />)}
            <text x="60" y="59" textAnchor="middle">{s.value}</text>
          </svg>
          <div>
            <b>{s.label}</b>
            <span>{s.delta === 0 ? "Same as last week" : `${Math.abs(s.delta)} ${s.delta > 0 ? "greedier" : "more afraid"} than last week`}</span>
            <div className="mkp-moods" aria-hidden>{s.history.map((h, i) => <i key={i} style={{ height: `${Math.max(6, h.value)}%` }} />)}</div>
          </div>
        </div>
      )}
    </Box>
  );
}

/* ── sectors ──────────────────────────────────────────────────────────────── */

interface Sector { symbol: string; label: string; region: "IN" | "US"; changePct: number | null }

export function Sectors() {
  const [d, setD] = useState<{ sectors: Sector[]; breadth: number | null } | null | "down">(null);
  useEffect(() => { void within<{ data?: { sectors: Sector[]; breadth: number | null } }>("/api/market/sectors").then((j) => setD(j?.data?.sectors?.length ? j.data : "down")); }, []);
  const all = d && d !== "down" ? d.sectors : [];
  const reach = Math.max(0.5, ...all.map((x) => Math.abs(x.changePct ?? 0)));
  return (
    <Box title="Sectors" className="mkp-sec" n={d && d !== "down" && d.breadth != null ? `${d.breadth.toFixed(0)}% are up` : null}>
      {!d && <Wait />}
      {d === "down" && <p className="mkp-quiet">The sector feed is not answering.</p>}
      {(["IN", "US"] as const).map((region) => {
        const list = all.filter((x) => x.region === region).sort((a, b) => (b.changePct ?? -99) - (a.changePct ?? -99));
        return list.length > 0 && (
          <Fragment key={region}>
            <h3>{region === "IN" ? "India" : "United States"}</h3>
            {list.map((x) => {
              const v = x.changePct;
              return (
                <div key={x.symbol} className="mkp-secrow">
                  <span>{x.label}</span>
                  <span className="mkp-bar">{v != null && <i className={v >= 0 ? "up" : "dn"} style={{ width: `${(Math.abs(v) / reach) * 50}%` }} />}</span>
                  <em className={v == null ? "" : v >= 0 ? "up" : "dn"}>{v == null ? "no price" : `${v >= 0 ? "+" : "−"}${Math.abs(v).toFixed(1)}%`}</em>
                </div>
              );
            })}
          </Fragment>
        );
      })}
    </Box>
  );
}

/* ── what is coming ───────────────────────────────────────────────────────── */

interface CalEvent { date: string; title: string; importance: string; why: string }

export function Upcoming() {
  const [d, setD] = useState<{ events: CalEvent[]; stale?: boolean; builtOn?: string; reason?: string } | null>(null);
  useEffect(() => {
    void within<{ data?: { events?: CalEvent[]; stale?: boolean; builtOn?: string; reason?: string } }>("/api/market/calendar")
      .then((j) => setD({ events: j?.data?.events ?? [], stale: j?.data?.stale, builtOn: j?.data?.builtOn, reason: j ? j.data?.reason : "That took too long. Reload to try again." }));
  }, []);
  const day = (iso: string) => { const t = new Date(`${iso}T00:00:00`); return Number.isNaN(t.getTime()) ? iso : t.toLocaleDateString("en-GB", { day: "numeric", month: "short" }); };
  return (
    <Box title="Coming up" n={d?.stale && d.builtOn ? `from ${day(d.builtOn)}` : null}>
      {!d && <Wait />}
      {d && !d.events.length && <p className="mkp-quiet">{d.reason ?? "Nothing with a date on it in today's headlines."}</p>}
      <div className="mkp-events">
        {d?.events.slice(0, 6).map((e, i) => (
          <div key={i} data-high={e.importance === "high" || undefined}><time>{day(e.date)}</time><div><b>{e.title}</b><span>{e.why}</span></div></div>
        ))}
      </div>
    </Box>
  );
}

/* ── what moves together ──────────────────────────────────────────────────── */

interface Corr { symbols: string[]; matrix: number[][]; days: number; mostCorrelated: { a: string; b: string; r: number }[] }

export function Correlation({ symbols }: { symbols: string[] }) {
  const [c, setC] = useState<Corr | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle");
  const picked = symbols.slice(0, 6);
  const run = async () => {
    setState("busy");
    const j = await within<{ ok?: boolean; data?: Corr }>(`/api/market/correlation?symbols=${encodeURIComponent(picked.join(","))}`);
    setC(j?.ok ? j.data ?? null : null);
    setState(j?.ok && j.data ? "idle" : "failed");
  };
  const pair = c?.mostCorrelated[0];
  return (
    <Box title="Moving together" n={c ? `${c.days} days` : null}>
      {!c && <p className="mkp-quiet">{picked.length < 2 ? "Follow at least two stocks to compare them." : state === "failed" ? "Not enough price history came back to compare them." : "Which of your names are really the same bet."}</p>}
      {c && (
        <div className="mkp-matrix" style={{ gridTemplateColumns: `62px repeat(${c.symbols.length}, 1fr)` }}>
          <span />{c.symbols.map((s) => <span key={s} title={bare(s)}>{bare(s).slice(0, 5)}</span>)}
          {c.symbols.map((row, i) => (
            <Fragment key={row}>
              <span title={bare(row)}>{bare(row).slice(0, 8)}</span>
              {c.matrix[i].map((v, j) => <i key={j} style={{ background: i === j ? "transparent" : `rgb(var(--arc-rgb) / ${(0.05 + Math.min(1, Math.abs(v)) * 0.6).toFixed(2)})` }} title={`${bare(row)} and ${bare(c.symbols[j])}: ${v.toFixed(2)}`}>{i === j ? "" : v.toFixed(1)}</i>)}
            </Fragment>
          ))}
        </div>
      )}
      {pair && <p className="mkp-quiet">{bare(pair.a)} and {bare(pair.b)} move closest, at {pair.r.toFixed(2)}.{Math.abs(pair.r) > 0.8 && " That is effectively one bet."}</p>}
      {picked.length >= 2 && !c && <button className="act" onClick={() => void run()} disabled={state === "busy"}>{state === "busy" ? <i className="spin-b" /> : <Network aria-hidden />} Compare them</button>}
    </Box>
  );
}
