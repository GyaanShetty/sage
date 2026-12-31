"use client";

/**
 * The budget, as a page.
 *
 * The engine for this already existed and had nowhere to live: plan,
 * 50/30/20 seeding, per-line status with projections, bucket rollups and
 * a cumulative spend curve, all reachable only through /api/budget and a
 * cramped panel on the portfolio page. Everything here reads that; none
 * of the arithmetic is redone in the client, because two implementations
 * of the same sum are two answers waiting to disagree.
 *
 * The page is built around one question — *am I going to overshoot* —
 * and everything is arranged by how directly it answers that:
 *
 *   1. LEFT TO SPEND, as the one big number, with the projection beside
 *      it. A total spent is history; what is left is a decision.
 *   2. THE CURVE: cumulative actual against the straight line of an even
 *      month. Above the line is overspending, and the gap at today is
 *      exactly how far. This is the only chart that answers the question
 *      directly, so it gets the width.
 *   3. THE LINES, sorted worst first. A budget page sorted alphabetically
 *      makes you read all of it to find the problem.
 *   4. BUCKETS, unbudgeted spend, and recurring commitments.
 *
 * Colour is spent where it means something: red for a line that is over
 * or heading over, green only for the savings bucket being met. Nothing
 * else is coloured, so the red actually reads as a warning.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, MailSearch, Pencil, Plus, RefreshCw, Trash2, Wand2, X } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { SayBox } from "@/features/add/say-box";
import { readRupees, type Purse } from "@/core/money";
import { useKept } from "@/lib/feed";
import { readJson } from "@/lib/share";
import { notifyDataChanged, useLive } from "@/lib/live";
import { asArray } from "@/lib/as-array";
import { tzDay } from "@/lib/config";
import {
  Donut, MonthHistogram, DailyBars, Radar, rupees as money, shadeFor,
  type Slice, type MonthBar, type Day, type Axis,
} from "./charts";
import { PurseSlab } from "./purse";
import "./budget.css";

interface Expense { id: string; amount: number; merchant: string; category: string; date: string; recurring: boolean }

type Bucket = "needs" | "wants" | "savings";

interface LineStatus {
  id: string; category: string; bucket: Bucket; limit: number;
  spent: number; remaining: number; usedPct: number; projected: number;
  state: "under" | "watch" | "over";
}
interface BucketStatus { bucket: Bucket; limit: number; spent: number; targetPct: number; actualPct: number }
interface Status {
  month: string; income: number; days: number; elapsed: number;
  lines: LineStatus[]; buckets: BucketStatus[];
  totalBudget: number; totalSpent: number;
  unbudgeted: { category: string; spent: number }[]; unbudgetedTotal: number;
  projectedTotal: number; leftToSpend: number; notes: string[];
}
interface Curve { day: number; spent: number; planned: number; future: boolean }
interface Analytics {
  months: MonthBar[];
  categories: { category: string; spent: number; pct: number }[];
  days: Day[];
  merchants: { merchant: string; spent: number; count: number }[];
  recurring: { merchant: string; spent: number; count: number }[];
  recurringTotal: number;
  medianMonth: number;
  thisMonthTotal: number;
}
interface Line { id: string; category: string; bucket: Bucket; limit: number }
interface Plan { month: string; income: number; basis: string; lines: Line[] }

const rupees = money;

const within = <T,>(p: Promise<T>, ms: number): Promise<T> => Promise.race([p, new Promise<never>((_, no) => setTimeout(() => no(new Error("late")), ms))]);

const monthLabel = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" })
    .format(new Date(y, mo - 1, 1));
};

const shiftMonth = (m: string, by: number) => {
  const [y, mo] = m.split("-").map(Number);
  const d = new Date(y, mo - 1 + by, 1);
  return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}`;
};

const thisMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}`;
};

/**
 * Cumulative spend against an even month.
 *
 * An area between the two lines rather than two lines: the GAP is the
 * reading, and two polylines make you measure it yourself. Above the
 * plan is filled; the future half of the plan line is dashed so a month
 * in progress does not look like a month that stopped.
 */
function SpendCurve({ curve, h = 230 }: { curve: Curve[]; h?: number }) {
  // Drawn at the width it is shown at, so the figures on it are never stretched.
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(880);
  useEffect(() => {
    if (!box.current) return;
    const seen = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);
  if (curve.length < 2) return <div ref={box}><p className="bg-quiet">No days yet this month.</p></div>;
  const pad = { l: 46, r: 12, t: 10, b: 20 };
  const iw = w - pad.l - pad.r, ih = h - pad.t - pad.b;
  const top = Math.max(1, ...curve.map((c) => Math.max(c.spent, c.planned)));
  const x = (d: number) => pad.l + ((d - 1) / Math.max(1, curve.length - 1)) * iw;
  const y = (v: number) => pad.t + ih - (v / top) * ih;

  const past = curve.filter((c) => !c.future);
  const spentLine = past.map((c) => `${x(c.day)},${y(c.spent)}`).join(" ");
  const planLine = curve.map((c) => `${x(c.day)},${y(c.planned)}`).join(" ");
  const last = past[past.length - 1];
  const over = last ? last.spent > last.planned : false;

  /* The band between actual and plan, closed back along the plan line. */
  const band = last
    ? `${past.map((c) => `${x(c.day)},${y(c.spent)}`).join(" ")} ` +
      `${[...past].reverse().map((c) => `${x(c.day)},${y(c.planned)}`).join(" ")}`
    : "";

  const ticks = [0, 0.5, 1].map((f) => ({ v: top * f, yy: y(top * f) }));

  return (
    <div ref={box}>
    <svg className="bg-curve" width={w} height={h} viewBox={`0 0 ${w} ${h}`}
         role="img" aria-label="Cumulative spend against an even month">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={pad.l} y1={t.yy} x2={w - pad.r} y2={t.yy} className="bg-grid" />
          <text x={pad.l - 6} y={t.yy + 3} className="bg-axis" textAnchor="end">
            {t.v >= 1000 ? `${Math.round(t.v / 1000)}k` : Math.round(t.v)}
          </text>
        </g>
      ))}
      {band && <polygon points={band} className={over ? "bg-band over" : "bg-band under"} />}
      <polyline points={planLine} className="bg-plan" fill="none" vectorEffect="non-scaling-stroke" />
      <polyline points={spentLine} className="bg-spent" fill="none" vectorEffect="non-scaling-stroke" />
      {last && <circle cx={x(last.day)} cy={y(last.spent)} r="3" className="bg-now" />}
      {curve.filter((c) => c.day % 7 === 0).map((c) => (
        <text key={c.day} x={x(c.day)} y={h - 6} className="bg-axis" textAnchor="middle">{c.day}</text>
      ))}
    </svg>
    </div>
  );
}

export function BudgetView() {
  const [month, setMonth] = useState(thisMonth());
  const [plan, setPlan] = useState<Plan | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [curve, setCurve] = useState<Curve[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [reachable, setReachable] = useState(true);
  const [an, setAn] = useState<Analytics | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  /* Quick entry. Three fields, because a form that asks for more is a
     form he will not fill in at the counter. */
  const [amount, setAmount] = useState("");
  const [merchant, setMerchant] = useState("");
  const [cat, setCat] = useState("food");
  const [cats, setCats] = useState<string[]>([]);
  const [on, setOn] = useState("");
  const [monthly, setMonthly] = useState(false);
  const [income, setIncome] = useState("");
  const [spent, setSpent] = useState<Expense[]>([]);
  /** The plan while it is being changed. Null when it is only being read. */
  const [draft, setDraft] = useState<Plan | null>(null);
  const [purse, setPurse] = useState<Purse | null>(null);
  /** Which account it came out of, when there is more than one. */
  const [from, setFrom] = useState("");

  const load = useCallback(async () => {
    /*
     * Twelve seconds, then say so.
     *
     * Both of these read the database, and when the database is the thing
     * that is wrong they do not fail — they hang. A page stuck on
     * "Reading the month…" forever is the worst of the three possible
     * states: it is indistinguishable from a page that is about to work,
     * so you wait instead of acting. Timed out and said plainly, it is a
     * fact you can do something with.
     */
    const q = month === thisMonth() ? "" : `?month=${month}`;
    const [b, e, a, m] = await Promise.all([
      within(readJson(`/api/budget${q}`), 12_000).catch(() => "unreachable" as const),
      within(readJson("/api/expenses"), 12_000).catch(() => null),
      /* A year of expenses, so it is allowed longer and is never what
         keeps the headline numbers off the screen. */
      within(readJson(`/api/budget/analytics${q}`), 20_000).catch(() => null),
      within(readJson("/api/money"), 12_000).catch(() => null),
    ]);
    if (m?.data) setPurse(m.data as Purse);
    setAn((a?.data as Analytics) ?? null);
    if (b === "unreachable") { setReachable(false); setLoaded(true); return; }
    setReachable(true);
    setPlan(b?.data?.plan ?? null);
    setStatus(b?.data?.status ?? null);
    setCurve(asArray<Curve>(b?.data?.curve));
    setSpent(asArray<Expense>(e?.data?.expenses));
    const known = asArray<string>(e?.data?.categories);
    if (known.length) { setCats(known); if (!known.includes(cat)) setCat(known[0]); }
    setLoaded(true);
    // `cat` is seeded from the response once; re-running on every keystroke
    // in the category box would fight the user for the field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month]);

  useLive(load, { everyMs: 120_000, scopes: ["expenses", "money", "assets"] });
  // Last time's figures while the new ones are on their way.
  const q = month === thisMonth() ? "" : `?month=${month}`;
  useKept(`/api/budget${q}`, (j: { data?: { plan: Plan | null; status: Status | null; curve: Curve[] } }) => { setPlan(j.data?.plan ?? null); setStatus(j.data?.status ?? null); setCurve(asArray<Curve>(j.data?.curve)); setLoaded(true); });
  useKept("/api/money", (j: { data?: Purse }) => { if (j.data) setPurse(j.data); });
  useKept(`/api/budget/analytics${q}`, (j: { data?: Analytics }) => setAn(j.data ?? null));
  useKept("/api/expenses", (j: { data?: { expenses: Expense[]; categories: string[] } }) => { setSpent(asArray<Expense>(j.data?.expenses)); });

  const act = async (label: string, body: Record<string, unknown>) => {
    setBusy(label); setErr(null);
    const r = await fetch("/api/budget", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ month, ...body }),
    }).then((x) => x.json()).catch(() => null);
    setBusy(null);
    if (!r?.ok) { setErr(r?.error ?? "That did not go through"); return false; }
    await load();
    return true;
  };

  const patch = (id: string, change: Partial<Line>) => setDraft((d) => d && ({ ...d, lines: d.lines.map((l) => (l.id === id ? { ...l, ...change } : l)) }));
  /** Adding a line starts an edit, so an unbudgeted category is one press from having one. */
  const addLine = (category = "", limit = 0) => setDraft((d) => {
    const from = d ?? plan;
    return from && ({ ...from, lines: [...from.lines, { id: crypto.randomUUID(), category, bucket: "wants" as Bucket, limit }] });
  });
  const keep = async () => {
    if (!draft) return;
    if (await act("save", { income: draft.income, basis: "custom", lines: draft.lines })) setDraft(null);
  };
  const forget = async (id: string) => {
    setSpent((list) => list.filter((x) => x.id !== id));
    await fetch(`/api/expenses?id=${id}`, { method: "DELETE" }).catch(() => null);
    notifyDataChanged("expenses");
  };

  const logExpense = async () => {
    const amt = readRupees(amount);
    if (amt === null || amt <= 0) { setErr("Enter an amount"); return; }
    setBusy("log"); setErr(null);
    const r = await fetch("/api/expenses", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({
        amount: amt, merchant: merchant.trim() || "Cash",
        category: cat, date: on && on !== tzDay() ? on : new Date().toISOString(), recurring: monthly, source: "manual", ...(from ? { account: from } : {}),
      }),
    }).then((x) => x.json()).catch(() => null);
    setBusy(null);
    if (!r?.ok) { setErr(r?.error ?? "That didn't save. Try once more."); return; }
    setAmount(""); setMerchant(""); setOn(""); setMonthly(false);
    notifyDataChanged("expenses");
  };

  /* Worst first. A budget page sorted alphabetically makes you read all
     of it to find the one line that is in trouble. */
  const lines = useMemo(
    () => [...(status?.lines ?? [])].sort((a, b) => b.usedPct - a.usedPct),
    [status],
  );

  /* Which categories are over, so the donut can mark exactly those and
     nothing else wears the accent. */
  const overBudget = useMemo(
    () => new Set((status?.lines ?? []).filter((l) => l.usedPct > 100).map((l) => l.category)),
    [status],
  );

  /* The five biggest LIMITS, not the five biggest spends: the radar is
     about how you are doing against the plan, and a category with no
     limit has no axis to be measured on. */
  const radarAxes = useMemo<Axis[]>(
    () => [...(status?.lines ?? [])]
      .filter((l) => l.limit > 0)
      .sort((a, b) => b.limit - a.limit)
      .slice(0, 5)
      .map((l) => ({ label: l.category, actual: l.spent, limit: l.limit })),
    [status],
  );

  const pace = status && status.elapsed > 0
    ? (status.totalSpent / status.elapsed) * status.days
    : 0;

  const over = status && status.leftToSpend < 0;
  const last = monthLabel(shiftMonth(month, -1)).split(" ")[0];
  const digits = (v: string) => Number(v.replace(/[^\d]/g, "")) || 0;

  return (
    <div className="pg bg">
      <PageHead
        title={!loaded ? "Reading the month" : status ? `${rupees(Math.abs(status.leftToSpend))} ${over ? "over" : "left to spend"}` : `No plan for ${monthLabel(month)}`}
        facts={[
          status && `${rupees(status.totalSpent)} of ${rupees(status.totalBudget)} gone`,
          status && status.days > status.elapsed && `${status.days - status.elapsed} days to go`,
          status && pace > 0 && (pace > status.totalBudget ? `Heading ${rupees(pace - status.totalBudget)} over` : `Heading ${rupees(status.totalBudget - pace)} under`),
        ]}
      >
        <button className="act icon" onClick={() => { setDraft(null); setMonth((m) => shiftMonth(m, -1)); }} aria-label="Previous month"><ChevronLeft aria-hidden /></button>
        <button className="act" onClick={() => setMonth(thisMonth())} disabled={month === thisMonth()}>{monthLabel(month)}</button>
        <button className="act icon" onClick={() => { setDraft(null); setMonth((m) => shiftMonth(m, 1)); }} aria-label="Next month"><ChevronRight aria-hidden /></button>
        {plan && !draft && <button className="act" onClick={() => setDraft(plan)}><Pencil aria-hidden /> Edit the plan</button>}
      </PageHead>

      {err && <p className="bg-err" role="status">{err}</p>}

      {(reachable || purse) && <PurseSlab p={purse} planned={plan?.income} />}

      {loaded && !reachable && (
        <Standby sight="plotter" title="The budget did not answer" actions={<button className="act" onClick={() => { setLoaded(false); void load(); }}><RefreshCw aria-hidden /> Try again</button>}>
          The database took longer than twelve seconds. Your month is fine; it just could not be read.
        </Standby>
      )}

      {loaded && reachable && !plan && (
        <Standby sight="plotter" title="Start from your income" actions={
          <form className="bg-start" onSubmit={(e) => { e.preventDefault(); void act("seed", { action: "seed", income: digits(income) }); }}>
            <input className="fld" inputMode="numeric" placeholder="Monthly income in rupees" value={income} onChange={(e) => setIncome(e.target.value)} aria-label="Monthly income" />
            <button className="act go" disabled={busy !== null || !digits(income)}>{busy === "seed" ? <i className="spin-b" /> : <Wand2 aria-hidden />} Make a plan</button>
            <button type="button" className="act" disabled={busy !== null} onClick={() => void act("copy", { action: "copy", from: shiftMonth(month, -1) })}>{busy === "copy" ? <i className="spin-b" /> : <Copy aria-hidden />} Copy {last}</button>
          </form>
        }>
          Half on needs, thirty per cent on wants, the rest saved. It is a first guess, and every line can be changed after.
        </Standby>
      )}

      {draft && (
        <Box title="The plan" n={`${rupees(draft.lines.reduce((n, l) => n + l.limit, 0))} of ${rupees(draft.income)} given a job`}>
          <div className="bg-edit">
            <div className="bg-er bg-eh"><span>Category</span><span>Kind</span><span>Limit</span><span /></div>
            {draft.lines.map((l) => (
              <div className="bg-er" key={l.id}>
                <input className="fld" value={l.category} onChange={(e) => patch(l.id, { category: e.target.value })} placeholder="Name" aria-label="Category" />
                <select className="fld" value={l.bucket} onChange={(e) => patch(l.id, { bucket: e.target.value as Bucket })} aria-label={`Kind of ${l.category || "line"}`}>{(["needs", "wants", "savings"] as const).map((b) => <option key={b}>{b}</option>)}</select>
                <input className="fld" inputMode="numeric" value={l.limit || ""} onChange={(e) => patch(l.id, { limit: digits(e.target.value) })} placeholder="0" aria-label={`Limit for ${l.category || "line"}`} />
                <button className="act icon" onClick={() => setDraft({ ...draft, lines: draft.lines.filter((x) => x.id !== l.id) })} aria-label={`Remove ${l.category || "line"}`}><Trash2 aria-hidden /></button>
              </div>
            ))}
          </div>
          <div className="bg-row">
            <button className="act" onClick={() => addLine()}><Plus aria-hidden /> Add a line</button>
            <label>Income <input className="fld" inputMode="numeric" value={draft.income || ""} onChange={(e) => setDraft({ ...draft, income: digits(e.target.value) })} /></label>
            <button className="act" onClick={() => setDraft(null)}><X aria-hidden /> Leave it as it was</button>
            <button className="act go" onClick={() => void keep()} disabled={busy !== null}>{busy === "save" ? <i className="spin-b" /> : <Check aria-hidden />} Save the plan</button>
          </div>
        </Box>
      )}

      <div className="bg-cols">
        {plan && (
          <Box title="Spending against an even month" className="bg-w8" n={<span className="bg-legend"><i className="k-spent" /> spent <i className="k-plan" /> even pace</span>}>
            <SpendCurve curve={curve} />
          </Box>
        )}

        {status && status.buckets.length > 0 && (
          <Box title="Needs, wants, savings" className="bg-w4" n="mark is the target">
            <div className="bg-buckets">
              {status.buckets.map((b) => (
                <div className="bg-bucket" key={b.bucket}>
                  <span>{b.bucket}</span><b>{Math.round(b.actualPct)}%</b>
                  <span className="bg-btrack">
                    <i style={{ width: `${Math.min(100, b.actualPct)}%` }} className={b.bucket === "savings" ? (b.actualPct >= b.targetPct ? "good" : "") : b.actualPct > b.targetPct ? "over" : ""} />
                    <u style={{ left: `${Math.min(100, b.targetPct)}%` }} />
                  </span>
                </div>
              ))}
            </div>
            {status.notes.length > 0 && <ul className="bg-notes">{status.notes.map((nt, i) => <li key={i}>{nt}</li>)}</ul>}
          </Box>
        )}

        {status && lines.length > 0 && (
          <Box title="By category" n="worst first" className="bg-w8">
            {lines.map((l) => (
              <div className={`bg-line ${l.state}`} key={l.id}>
                <span>{l.category}</span>
                <span className="bg-line-b">
                  {/* A second mark shows where this pace lands by the end of
                      the month, which is the part you can still change. */}
                  <i style={{ width: `${Math.min(100, l.usedPct)}%` }} />
                  {l.projected > l.limit && l.limit > 0 && <u style={{ left: `${Math.min(99, (l.limit / Math.max(l.projected, 1)) * 100)}%` }} title={`Heading for ${rupees(l.projected)}`} />}
                </span>
                <b>{rupees(l.spent)}</b><span>of {rupees(l.limit)}</span><em>{Math.round(l.usedPct)}%</em>
              </div>
            ))}
            {status.unbudgeted.length > 0 && (
              <div className="bg-unb">
                <span>{rupees(status.unbudgetedTotal)} went on things with no line:</span>
                {status.unbudgeted.map((u) => <button className="act" key={u.category} onClick={() => addLine(u.category, Math.ceil(u.spent / 100) * 100)} title="Give it a line"><Plus aria-hidden /> {u.category} {rupees(u.spent)}</button>)}
              </div>
            )}
          </Box>
        )}

        <Box title="Log an expense" className="bg-w4">
          <div className="bg-say"><SayBox form="expense" place="240 on lunch, or a photo of the bill" onFill={([i]) => {
            const v = i.values;
            if (v.amount) setAmount(String(v.amount));
            if (v.merchant) setMerchant(String(v.merchant));
            if (v.category) { const c = String(v.category).toLowerCase(); setCat(cats.find((x) => x.toLowerCase() === c) ?? cats.find((x) => c.includes(x.toLowerCase()) || x.toLowerCase().includes(c)) ?? cat); }
            if (v.date) setOn(String(v.date));
            setMonthly(v.recurring === true);
          }} /></div>
          <form className="bg-quick" onSubmit={(e) => { e.preventDefault(); void logExpense(); }}>
            <input className="fld" inputMode="decimal" placeholder="Rupees" value={amount} onChange={(e) => setAmount(e.target.value)} aria-label="Amount" />
            <select className="fld" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">{(cats.length ? cats : ["food", "transport", "shopping", "bills", "other"]).map((c) => <option key={c}>{c}</option>)}</select>
            <input className="fld bg-full" placeholder="Where" value={merchant} onChange={(e) => setMerchant(e.target.value)} aria-label="Where" />
            <label className="bg-f"><span>Day</span><input className="fld" type="date" max={tzDay()} value={on || tzDay()} onChange={(e) => setOn(e.target.value)} /></label>
            {(purse?.accounts.length ?? 0) > 1 && <label className="bg-f"><span>Out of</span><select className="fld" value={from || purse!.accounts.find((a) => a.main)?.id} onChange={(e) => setFrom(e.target.value)}>{purse!.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
            <label className="bg-yes"><input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} /> Every month</label>
            <button className="act go" disabled={busy === "log"}>{busy === "log" ? <i className="spin-b" /> : <Plus aria-hidden />} Log it</button>
            {/* It costs a model call, so it is a press and not something the page does by itself. */}
            <button type="button" className="act" disabled={busy === "scan"} onClick={async () => {
              setBusy("scan"); setErr(null);
              const r = await fetch("/api/expenses", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "scan" }) }).then((x) => x.json()).catch(() => null);
              setBusy(null);
              setErr(r?.data ? `${r.data.added ?? 0} found in your mail` : r?.error ?? "Your mail could not be read");
              notifyDataChanged("expenses");
            }}>{busy === "scan" ? <i className="spin-b" /> : <MailSearch aria-hidden />} Scan mail</button>
          </form>
          <div className="bg-recent">
            {!spent.length && loaded && <p className="bg-quiet">Nothing logged yet.</p>}
            {spent.slice(0, 7).map((x) => (
              <div key={x.id}>
                <span>{x.merchant}<i>{x.category}{x.recurring ? ", every month" : ""}, {new Date(x.date).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</i></span>
                <b>{rupees(x.amount)}</b>
                <button onClick={() => void forget(x.id)} aria-label={`Remove ${x.merchant}`} title="Remove"><Trash2 aria-hidden /></button>
              </div>
            ))}
          </div>
        </Box>

        {an && an.categories.length > 0 && (
          <Box title="Where it goes" n={monthLabel(month).split(" ")[0]} className="bg-w6">
            <Donut total={an.thisMonthTotal} slices={an.categories.map<Slice>((c) => ({ label: c.category, value: c.spent, over: overBudget.has(c.category) }))} />
          </Box>
        )}

        {radarAxes.length >= 3 && (
          <Box title="Against your limits" n="the biggest five" className="bg-w6">
            <div className="bg-radar-wrap">
              <Radar axes={radarAxes} />
              <ul className="bg-rd-key">
                {radarAxes.map((a) => {
                  const pct = a.limit > 0 ? (a.actual / a.limit) * 100 : 0;
                  return <li key={a.label} className={pct > 100 ? "over" : undefined}><span className="k">{a.label}</span><span className="v num">{rupees(a.actual)}</span><b className="num">{Math.round(pct)}%</b></li>;
                })}
              </ul>
            </div>
          </Box>
        )}

        {an && an.days.length > 0 && <Box title="Day by day" n="weekends marked" className="bg-w6"><DailyBars days={an.days} /></Box>}
        {an && an.months.length > 1 && <Box title="Month by month" n={an.medianMonth > 0 ? `${rupees(an.medianMonth)} is usual` : null} className="bg-w6"><MonthHistogram months={an.months} median={an.medianMonth} /></Box>}

        {an && an.merchants.length > 0 && <Box title="Who you paid" className="bg-w6"><Rank rows={an.merchants} /></Box>}
        {an && an.recurring.length > 0 && <Box title="Already spoken for each month" n={rupees(an.recurringTotal)} className="bg-w6"><Rank rows={an.recurring} /></Box>}
      </div>
    </div>
  );
}

function Rank({ rows }: { rows: { merchant: string; spent: number; count: number }[] }) {
  const top = Math.max(1, ...rows.map((r) => r.spent));
  return (
    <div className="bg-rank">
      {rows.map((m, i) => (
        <div key={m.merchant}><span>{m.merchant}</span><i style={{ width: `${(m.spent / top) * 100}%`, background: shadeFor(i) }} /><b>{rupees(m.spent)}</b><em>{m.count > 1 ? `${m.count} times` : "once"}</em></div>
      ))}
    </div>
  );
}
