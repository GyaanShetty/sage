"use client";

import { useState } from "react";
import Link from "next/link";
import { Pane, Row, Empty } from "@/components/pane";
import { PaneForm } from "@/components/pane-form";
import { BarStrip } from "@/components/instruments";
import { useLive } from "@/lib/live";
import { asArray } from "@/lib/as-array";
import { TZ } from "@/lib/config";

/**
 * The panes the wall needed that did not exist yet.
 *
 * Every one of them reads an endpoint SAGE already serves. That is the
 * constraint the whole dashboard is built on: density comes from showing what
 * is already known, tightly — not from adding upstreams, which on a free tier
 * is also how the budget dies.
 */

const pad = (n: number) => String(n).padStart(2, "0");

function Go({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="pane-go" href={href}>{children}</Link>;
}

/* ── 07 SYSTEM ACTIVITY ───────────────────────────────────────────────────
   Events per day for the last week. The day keys come from the API in IST;
   deriving them here from toISOString would shift every bar by 5h30 and put
   late-evening activity on the wrong day. */
export function ActivityTile({ n }: { n?: number }) {
  const [days, setDays] = useState<{ day: string; count: number }[] | null>(null);

  useLive(
    () => fetch("/api/events/daily").then((r) => r.json())
      .then((j) => setDays(asArray<{ day: string; count: number }>(j?.data))).catch(() => setDays([])),
    { everyMs: 300_000 },
  );

  const label = (day: string) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: TZ, weekday: "short" })
      .format(new Date(`${day}T12:00:00Z`)).toUpperCase();

  const rows = days ?? [];
  const peak = Math.max(1, ...rows.map((d) => d.count));

  return (
    <Pane n={n} title="System Activity" status="EVENTS / DAY">
      {rows.length === 0 && <Empty reason="Nothing logged this week" plate="ledger" action="Open the log" href="/sitrep" />}
      {/* An empty histogram is not a small histogram — it is an empty box with
          a minimum height, holding space it has nothing to put in. */}
      {rows.length > 0 && <div className="acts">
        {rows.map((d) => (
          <div className="wact" key={d.day}>
            <span className="wact-n">{d.count}</span>
            <span className="wact-b" style={{ height: `${(d.count / peak) * 100}%` }} />
            <span className="wact-k">{label(d.day)}</span>
          </div>
        ))}
      </div>}
    </Pane>
  );
}

export { BarStrip };

/* ── 24 CODE ──────────────────────────────────────────────────────────────
   The daily LeetCode problem and where he stands.

   Functional rather than decorative: the title is a link straight into the
   problem, and the split by difficulty is the number that actually tells you
   whether the practice is going anywhere — "1,284 solved" does not. */
interface LeetDaily { date: string; link: string; title: string; difficulty: string }
interface LeetStats {
  username: string; ranking: number | null;
  solved: { all: number; easy: number; medium: number; hard: number };
  streak: number; todaySolved: number;
}

export function CodeTile({ n }: { n?: number }) {
  const [d, setD] = useState<{ daily: LeetDaily | null; stats: LeetStats | null } | null>(null);

  useLive(
    () => fetch("/api/leetcode").then((r) => r.json()).then((j) => setD(j?.data ?? null)).catch(() => setD(null)),
    { everyMs: 1_800_000 },
  );

  const s = d?.stats;
  const solvedToday = (s?.todaySolved ?? 0) > 0;

  return (
    <Pane
      n={n}
      title="Code"
      status={<Go href="/code">{s ? `${s.streak}D STREAK` : "LEETCODE"}</Go>}
      live={solvedToday}
    >
      {!d && <div className="tile-wait">ACQUIRING…</div>}
      {d?.daily && (
        <a className="cd-daily" href={d.daily.link} target="_blank" rel="noreferrer">
          <span className="tile-cap">DAILY · {d.daily.difficulty.toUpperCase()}</span>
          <span className="cd-t">{d.daily.title}</span>
        </a>
      )}
      {s && (
        <>
          <Row k="Solved" v={String(s.solved.all)} tone="signal" />
          <Row k="Easy / Med / Hard" v={`${s.solved.easy} · ${s.solved.medium} · ${s.solved.hard}`} />
          {s.ranking != null && <Row k="Rank" v={s.ranking.toLocaleString("en-IN")} tone="muted" />}
          <Row k="Today" v={solvedToday ? `${s.todaySolved} DONE` : "NOT YET"} tone={solvedToday ? "up" : "down"} />
        </>
      )}
      {d && !s && <Empty reason="No LeetCode profile" action="Set your username" href="/settings" />}
    </Pane>
  );
}

/* ── 31 REVIEW ────────────────────────────────────────────────────────────
   Flashcards due today.

   Due count first and total second, because "12 due" is the number that
   decides whether you sit down; "340 cards" never has. The pane links into
   the review screen, which is where the work actually happens. */
export function ReviewTile({ n }: { n?: number }) {
  const [d, setD] = useState<{ cards: { id: string; front: string }[]; total: number } | null>(null);

  useLive(
    () => fetch("/api/review").then((r) => r.json())
      .then((j) => setD({ cards: asArray(j?.data?.cards), total: Number(j?.data?.total ?? 0) })).catch(() => setD(null)),
    { everyMs: 600_000 },
  );

  const due = d?.cards.length ?? 0;

  return (
    <Pane n={n} title="Review" status={<Go href="/review">{d ? `${d.total} CARDS` : "…"}</Go>} live={due > 0}>
      {!d && <div className="tile-wait">ACQUIRING…</div>}
      {d && (
        <>
          <div className="tstat">
            <span className={`tstat-v${due > 0 ? " signal" : ""}`}>{pad(due)}</span>
            <span className="tstat-k">DUE TODAY</span>
          </div>
          {due === 0 && <Empty reason="Nothing due today" action="Review anyway" href="/review" />}
          {d.cards.slice(0, 4).map((c) => (
            <div className="psh" key={c.id}><span className="psh-t">{c.front}</span></div>
          ))}
        </>
      )}
    </Pane>
  );
}

/* ── 33 SPEND ─────────────────────────────────────────────────────────────
   Thirty days out, by category, largest first.

   The total is the least useful number here and goes last: you already know
   roughly what you spend. Where it went is the thing you cannot recall, and
   the recurring line is the one that quietly grows while nobody looks at it. */
interface Spend { total: number; byCategory: Record<string, number>; recurring: { merchant: string; amount: number }[] }

export function SpendTile({ n }: { n?: number }) {
  const [s, setS] = useState<Spend | null | undefined>(undefined);

  useLive(
    () => fetch("/api/expenses").then((r) => r.json())
      .then((j) => setS(j?.data?.summary ?? null)).catch(() => setS(null)),
    { everyMs: 600_000 },
  );

  const cats = Object.entries(s?.byCategory ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const rupees = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`;
  const subs = asArray<{ merchant: string; amount: number }>(s?.recurring);

  return (
    <Pane
      n={n}
      title="Spend"
      status={<Go href="/portfolio">30 DAYS</Go>}
      live={!!s?.total}
      edit={
        <PaneForm
          endpoint="/api/expenses"
          submitLabel="LOG"
          fields={[
            { name: "amount", label: "Amount ₹", type: "number", required: true },
            { name: "merchant", label: "Merchant", required: true },
            { name: "category", label: "Category", type: "select", fallback: "other",
              options: ["food", "transport", "bills", "subscriptions", "health", "other"]
                .map((c) => ({ value: c, label: c.toUpperCase() })) },
          ]}
        />
      }
    >
      {s === undefined && <div className="tile-wait">ACQUIRING…</div>}
      {(s === null || (s && !s.total)) && <Empty reason="Nothing logged" action="Add an expense" href="/portfolio" />}
      {!!s?.total && (
        <>
          <div className="tstat">
            <span className="tstat-v">{rupees(s.total)}</span>
            <span className="tstat-k">LAST 30 DAYS</span>
          </div>
          {cats.map(([cat, amt]) => (
            <Row key={cat} k={cat} v={rupees(amt)} />
          ))}
          {subs.length > 0 && (
            <Row k="Recurring" v={rupees(subs.reduce((a, x) => a + x.amount, 0))} tone="signal" />
          )}
        </>
      )}
    </Pane>
  );
}
