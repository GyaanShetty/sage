"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowRightLeft, ArrowUpRight, Check, Flame, Hourglass, Pencil, Plus, Repeat, Trash2, X } from "lucide-react";
import { SOURCES, type Purse } from "@/core/money";
import { Lines } from "@/components/skeleton";
import { SayBox } from "@/features/add/say-box";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { addDays } from "@/core/habits";
import { tzDay } from "@/lib/config";
import { rupees } from "./charts";
import { BurnChart, dayName, InOut } from "./purse-chart";
import "@/components/kit.css";
import "./purse.css";

type Said = { text: string; bad?: boolean; gap?: { amount: number; account: string; at: string } } | null;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const post = (body: Record<string, unknown>) => fetch("/api/money", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).catch(() => ({ ok: false, error: "That didn't get through. Try once more." }));

/**
 * What you have, what came, what went, and how long it lasts.
 *
 * One slab, because it is one subject read from four sides. The balance is said
 * by whoever owns the money and then moved by what is logged; nothing here is
 * read from a bank. When the two drift apart, saying the balance again shows by
 * how much and offers to put the difference down as spending.
 */
export function PurseSlab({ p, planned }: { p: Purse | null; planned?: number }) {
  const [busy, setBusy] = useState(""), [said, setSaid] = useState<Said>(null), [edit, setEdit] = useState<string | null>(null), [open, setOpen] = useState<"" | "move" | "in">("");
  if (!p) return <section className="mny" aria-label="Your money"><div className="mny-hero"><Lines n={4} label="Reading your money" /></div></section>;

  const run = async (key: string, body: Record<string, unknown>) => {
    if (busy) return null;
    setBusy(key); setSaid(null);
    const j = await post(body);
    setBusy("");
    if (!j.ok) { setSaid({ text: j.error ?? "That didn't save.", bad: true }); return null; }
    sound.tick(); notifyDataChanged("money");
    return j.data as { id?: string; said?: string; gap?: number; at?: string };
  };
  const balance = async (body: Record<string, unknown>) => {
    const d = await run("balance", { action: "balance", ...body });
    if (!d) return;
    setEdit(null);
    setSaid({ text: d.said ?? "Saved.", ...(d.gap && d.gap < 0 ? { gap: { amount: -d.gap, account: d.id!, at: d.at! } } : {}) });
  };
  const net = p.came - p.went, dry = p.ahead?.dry, today = tzDay(), wide = p.accounts.length > 0;

  return (
    <section className={`mny${wide ? "" : " new"}`} aria-label="Your money">
      <div className="mny-hero">
        <h2>{wide ? "You have" : "How much do you have right now?"}</h2>
        {wide ? (
          <>
            <p className={`k-big${p.total! < 0 ? " mny-neg" : ""}`}>{p.total! < 0 ? "-" : ""}{rupees(Math.abs(p.total!))}</p>
            <ul className="mny-acc">
              {p.accounts.map((a) => <li key={a.id}>
                {edit === a.id ? <Set busy={busy === "balance"} was={a.now} name={a.name} onNo={() => setEdit(null)} onYes={(amount) => void balance({ id: a.id, amount })} /> : (
                  <>
                    <span><b>{a.name}</b>{a.main || p.accounts.length < 2 ? <i>{p.accounts.length > 1 ? "spending comes out of this" : `said ${dayName(tzDay(new Date(a.at.length === 10 ? `${a.at}T06:00:00Z` : a.at)))}`}</i>
                      : <button className="mny-main" onClick={() => void run("main", { action: "main", id: a.id }).then((d) => d && setSaid({ text: d.said! }))} aria-label={`Take spending out of ${a.name}`}>Spend from this one</button>}</span><em>{rupees(a.now)}</em>
                    <button className="mny-i" onClick={() => { setEdit(a.id); setSaid(null); }} aria-label={`Change what is in ${a.name}`} title="Say what is in it now"><Pencil aria-hidden /></button>
                  </>
                )}
              </li>)}
              {edit === "new" && <li><Start busy={busy === "balance"} first={false} onYes={(b) => void balance(b)} onNo={() => setEdit(null)} /></li>}
            </ul>
            <div className="mny-do">
              {edit !== "new" && <button className="act" onClick={() => setEdit("new")}><Plus aria-hidden /> Account or cash</button>}
              {p.accounts.length > 1 && <button className="act" aria-expanded={open === "move"} onClick={() => setOpen(open === "move" ? "" : "move")}><ArrowRightLeft aria-hidden /> Move money</button>}
            </div>
            {open === "move" && <Move accounts={p.accounts} busy={busy === "move"} onYes={(b) => void run("move", { action: "move", ...b }).then((d) => { if (d) { setOpen(""); setSaid({ text: d.said! }); } })} />}
          </>
        ) : (
          <>
            <p className="k-note">Say it once. After that it goes down with what you spend and up with what comes in, and you can correct it any time.</p>
            <Start busy={busy === "balance"} first onYes={(b) => void balance(b)} />
          </>
        )}
        {said && <div className={`mny-said${said.bad ? " bad" : ""}`} role={said.bad ? "alert" : "status"}>
          <p>{said.text}{said.gap && ` ${rupees(said.gap.amount)} went on something you didn't log.`}</p>
          {said.gap && <button className="act" disabled={!!busy} onClick={() => { const g = said.gap!; void run("gap", { action: "gap", ...g }).then((d) => d && setSaid({ text: `${rupees(g.amount)} put down as spending.` })); }}>Log it as spent</button>}
          <button className="mny-i" onClick={() => setSaid(null)} aria-label="Close this"><X aria-hidden /></button>
        </div>}
      </div>

      <div className="mny-burn">
        <header><h2>Balance</h2><p><span><i className="s" /> what happened</span><span><i className="d" /> at this rate</span></p></header>
        {p.past.length ? <BurnChart past={p.past} ahead={p.ahead} /> : <p className="mny-none">Your balance day by day, and where it is heading, is drawn here once you say what you have.</p>}
        {p.past.length > 0 && <p className="k-note">{!p.burn ? "A week of logged spending is needed before it can say where this is heading." : dry ? `At this rate it runs out on ${dayName(dry, dry.slice(0, 4) !== today.slice(0, 4))}.` : p.ahead ? `At this rate it is ${rupees(p.ahead.line.at(-1)!.v)} on ${dayName(p.ahead.line.at(-1)!.day)}${p.ahead.lowest && p.ahead.lowest.v < p.ahead.line.at(-1)!.v ? `, and lowest at ${rupees(p.ahead.lowest.v)} on ${dayName(p.ahead.lowest.day)}` : ""}.` : ""}</p>}
      </div>

      <dl className="mny-four">
        <div><dt><ArrowDownLeft aria-hidden /> Came in</dt><dd>{rupees(p.came)}</dd><dd>{p.came ? "this month" : planned ? `nothing logged, the plan says ${rupees(planned)}` : "nothing logged this month"}</dd></div>
        <div><dt><ArrowUpRight aria-hidden /> Spent</dt><dd>{rupees(p.went)}</dd><dd>{p.came ? (net >= 0 ? `${rupees(net)} kept so far` : `${rupees(-net)} more than came in`) : "this month"}</dd></div>
        <div><dt><Flame aria-hidden /> Burn</dt><dd>{p.burn ? <>{rupees(p.burn.daily)}<small> a day</small></> : "Not yet"}</dd><dd>{p.burn ? `over ${p.burn.days} days${p.burn.bills.length ? `, ${rupees(p.burn.loose)} without bills` : ""}` : "needs a week of spending"}</dd></div>
        <div><dt><Hourglass aria-hidden /> Lasts</dt><dd>{p.lasts === null ? "Not yet" : p.lasts > 730 ? "Over 2 years" : <>{p.lasts}<small> {p.lasts === 1 ? "day" : "days"}</small></>}</dd><dd>{p.lasts === null ? (wide ? "needs a week of spending" : "needs a balance") : p.lasts > 730 ? "with nothing coming in" : `to ${dayName(addDays(today, p.lasts), p.lasts > 200)}, with nothing coming in`}</dd></div>
      </dl>

      <div className="mny-flow">
        <header><h2>In and out</h2><p><span><i className="k-in" /> came in</span><span><i className="k-out" /> spent</span></p></header>
        {p.months.length ? <InOut months={p.months} /> : <p className="mny-none">Each month&rsquo;s income beside its spending goes here.</p>}
      </div>

      <div className="mny-come">
        <header><h2>Income</h2><button className="act" aria-expanded={open === "in"} onClick={() => setOpen(open === "in" ? "" : "in")}>{open === "in" ? <X aria-hidden /> : <Plus aria-hidden />} {open === "in" ? "Close" : "Log income"}</button></header>
        {open === "in" && <Came p={p} busy={busy === "in"} onYes={async (b) => { const d = await run("in", { action: "in", ...b }); if (d) { setSaid({ text: d.said! }); setOpen(""); } return !!d; }} />}
        {!p.incomes.length && open !== "in" && <p className="mny-none">Salary, a stipend, a refund, money from home. Log it and the balance goes up.</p>}
        <ul>{p.incomes.slice(0, open === "in" ? 3 : 6).map((i) => <li key={i.id}><span><b>{i.from}</b><i>{cap(i.kind)}, {dayName(tzDay(new Date(i.date.length === 10 ? `${i.date}T06:00:00Z` : i.date)))}{i.repeats && <> <Repeat aria-label="every month" /></>}</i></span><em>+{rupees(i.amount)}</em><button className="mny-i" aria-label={`Remove ${rupees(i.amount)} from ${i.from}`} title="Remove" onClick={async () => { const r = await fetch(`/api/money?id=${i.id}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null); if (r?.ok) { notifyDataChanged("money"); setSaid({ text: "Removed. It is in the trash if you want it back." }); } else setSaid({ text: "That didn't go. Try once more.", bad: true }); }}><Trash2 aria-hidden /></button></li>)}</ul>
      </div>
    </section>
  );
}

function Set({ was, name, busy, onYes, onNo }: { was: number; name: string; busy: boolean; onYes: (v: string) => void; onNo: () => void }) {
  const [v, setV] = useState(String(was));
  return (
    <form className="mny-set" onSubmit={(e) => { e.preventDefault(); if (v.trim()) onYes(v); }} onKeyDown={(e) => { if (e.key === "Escape") onNo(); }}>
      <label><span>In {name} now</span><input className="fld" inputMode="decimal" value={v} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setV(e.target.value)} /></label>
      <button className="act go" disabled={busy || !v.trim()}>{busy ? <i className="spin-b" /> : "Save"}</button><button type="button" className="mny-i" onClick={onNo} aria-label="Leave it"><X aria-hidden /></button>
    </form>
  );
}

function Start({ first, busy, onYes, onNo }: { first: boolean; busy: boolean; onYes: (b: Record<string, unknown>) => void; onNo?: () => void }) {
  const [amount, setAmount] = useState(""), [name, setName] = useState(""), [kind, setKind] = useState<"bank" | "cash">("bank");
  return (
    <form className="mny-start" onSubmit={(e) => { e.preventDefault(); if (amount.trim()) onYes({ amount, kind, name: name.trim() || (kind === "cash" ? "Cash" : "Bank account") }); }}>
      <div className="pick" role="group" aria-label="Where it is"><button type="button" aria-pressed={kind === "bank"} onClick={() => setKind("bank")}>In a bank</button><button type="button" aria-pressed={kind === "cash"} onClick={() => setKind("cash")}>In cash</button></div>
      <label><span>Rupees</span><input className="fld" inputMode="decimal" placeholder="42,000" value={amount} autoFocus={!first} onChange={(e) => setAmount(e.target.value)} /></label>
      <label><span>Call it</span><input className="fld" placeholder={kind === "cash" ? "Cash" : "HDFC"} value={name} onChange={(e) => setName(e.target.value)} /></label>
      <button className="act go" disabled={busy || !amount.trim()}>{busy ? <i className="spin-b" /> : <Check aria-hidden />} {first ? "Start from this" : "Add it"}</button>{onNo && <button type="button" className="act" onClick={onNo}>Leave it</button>}
    </form>
  );
}

function Move({ accounts, busy, onYes }: { accounts: Purse["accounts"]; busy: boolean; onYes: (b: Record<string, unknown>) => void }) {
  const [from, setFrom] = useState(accounts[0].id), [to, setTo] = useState(accounts[1].id), [amount, setAmount] = useState("");
  const list = (v: string, set: (v: string) => void, label: string) => <label><span>{label}</span><select className="fld" value={v} onChange={(e) => set(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>;
  return <form className="mny-start" onSubmit={(e) => { e.preventDefault(); onYes({ from, to, amount }); }}>{list(from, setFrom, "From")}{list(to, setTo, "To")}<label><span>Rupees</span><input className="fld" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><button className="act go" disabled={busy || !amount.trim() || from === to}>{busy ? <i className="spin-b" /> : <ArrowRightLeft aria-hidden />} Move it</button></form>;
}

function Came({ p, busy, onYes }: { p: Purse; busy: boolean; onYes: (b: Record<string, unknown>) => Promise<boolean> }) {
  const today = tzDay(), last = p.incomes.find((i) => i.repeats);
  const [v, setV] = useState<Record<string, string | boolean>>({ amount: "", from: "", kind: "salary", date: today, repeats: false, account: p.accounts.find((a) => a.main)?.id ?? "" }), set = (k: string, x: string | boolean) => setV((was) => ({ ...was, [k]: x }));
  return (
    <div className="mny-came">
      <SayBox form="income" place="Got 20,000 stipend yesterday" onFill={([i]) => setV((was) => ({ ...was, ...Object.fromEntries(Object.entries(i.values).map(([k, x]) => [k, typeof x === "number" ? String(x) : x])) }))} />
      <form className="mny-start" onSubmit={(e) => { e.preventDefault(); void onYes(v); }}>
        <label><span>Rupees</span><input className="fld" inputMode="decimal" value={String(v.amount)} onChange={(e) => set("amount", e.target.value)} /></label>
        <label><span>From</span><input className="fld" value={String(v.from)} placeholder={last?.from ?? "Who paid"} onChange={(e) => set("from", e.target.value)} /></label>
        <label><span>What for</span><select className="fld" value={String(v.kind)} onChange={(e) => set("kind", e.target.value)}>{SOURCES.map((s) => <option key={s} value={s}>{cap(s)}</option>)}</select></label>
        <label><span>Day</span><input className="fld" type="date" max={today} value={String(v.date)} onChange={(e) => set("date", e.target.value)} /></label>
        {p.accounts.length > 1 && <label><span>Into</span><select className="fld" value={String(v.account)} onChange={(e) => set("account", e.target.value)}>{p.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}
        <label className="mny-yes"><input type="checkbox" checked={v.repeats === true} onChange={(e) => set("repeats", e.target.checked)} /> Every month</label>
        <button className="act go" disabled={busy || !String(v.amount).trim()}>{busy ? <i className="spin-b" /> : <Check aria-hidden />} Log it</button>
      </form>
    </div>
  );
}
