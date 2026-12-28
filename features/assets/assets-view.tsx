"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Pencil, Plus, Trash2 } from "lucide-react";
import { Lines } from "@/components/candles";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { GROUPS, kindAt, perMonth, sayDays, type Due, type Group, type Item, type Register } from "@/core/assets";
import { ask } from "@/lib/ask";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { toast } from "@/lib/toast";
import { AssetForm, type Draft } from "./form";
import { Vault, type Stood } from "./vault";
import "./assets.css";

interface Data { register: Register; history: { day: string; net: number }[]; spotted: { name: string; amount: number }[] }

export const short = (n: number): string => { const a = Math.abs(n), s = n < 0 ? "−" : ""; return a >= 1e7 ? `${s}₹${(a / 1e7).toFixed(2)} crore` : a >= 1e5 ? `${s}₹${(a / 1e5).toFixed(2)} lakh` : `${s}${rupees(a)}`; };
const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
/** What can be marked as done from the dates list. */
const DONE: Record<string, string> = { "service due": "Serviced", renews: "Renewed", "bill due": "Paid" };

export function AssetsView() {
  const f = useFeed<Data>("/api/assets", { everyMs: 300_000, scopes: ["assets", "budget"] });
  const at = useSearchParams(), router = useRouter(), add = at.get("add");
  const [draft, setDraft] = useState<Draft | null>(null), [on, setOn] = useState<string | null>(null), [look, setLook] = useState<Group | null>(null);
  useEffect(() => { if (add) { setDraft({ kind: kindAt(add) ? add : undefined, name: at.get("name") ?? undefined }); window.history.replaceState(null, "", "/assets"); } }, [add, at]);
  const r = f.data?.register;

  const stood = useMemo<Stood[]>(() => r ? [
    ...r.items.filter((x) => kindAt(x.kind)!.group !== "cover" && kindAt(x.kind)!.group !== "regular").map((x) => ({ id: x.id, name: x.name, group: kindAt(x.kind)!.group, now: x.worth.now, days: x.due[0]?.days ?? null, what: x.due[0]?.what ?? null })),
    ...(r.shares.count ? [{ id: "shares", name: "Shares", group: "invested" as Group, now: r.shares.now, days: null, what: null }] : []),
  ] : [], [r]);

  const pick = useCallback((id: string) => { if (id === "shares") { router.push("/portfolio"); return; } setOn(id); document.getElementById(`as-${id}`)?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [router]);
  const settle = async (d: Due) => {
    try { const x = await ask<{ said: string }>("/api/assets", { action: "settle", id: d.item }); sound.chime(); toast(d.name, x.said); notifyDataChanged("assets"); } catch (e) { sound.error(); toast(d.name, (e as Error).message); }
  };
  const drop = async (x: Item) => {
    const ok = await fetch(`/api/assets?id=${encodeURIComponent(x.id)}`, { method: "DELETE" }).then((q) => q.json()).then((q) => q.ok, () => false);
    toast(x.name, ok ? "Taken off the books. It's in the bin for 30 days." : "That didn't work. It's still here."); if (ok) notifyDataChanged("assets"); else sound.error();
  };

  const past = f.data?.history ?? [], first = past[0], since = first && r ? r.net - first.net : 0;
  const empty = !!r && !r.items.length;
  return (
    <div className="pg as">
      <PageHead
        title={!r ? (f.failed ? "The register couldn't be read" : "Opening the vault") : empty && !r.shares.count ? "Nothing on the books yet" : `${short(r.net)} to your name`}
        facts={r ? [r.owed > 0 && `${short(r.own)} owned, ${short(r.owed)} owed`, r.monthly > 0 && `${rupees(r.monthly)} leaves each month`, r.cover > 0 && `insured for ${short(r.cover)}`, past.length > 1 && `${since >= 0 ? "up" : "down"} ${short(Math.abs(since))} since ${day(first.day)}`] : []}
      >
        <button className="act go" onClick={() => setDraft({})}><Plus aria-hidden /> Add something</button>
      </PageHead>

      {draft && <AssetForm key={`${draft.id}${draft.kind}${draft.name}`} draft={draft} close={() => setDraft(null)} saved={(name) => { toast(name, draft.id ? "Changed." : "On the books."); setDraft(null); notifyDataChanged("assets"); }} />}

      {!r ? <p className="waiting">{f.failed ? <button className="act" onClick={() => notifyDataChanged("assets")}>Try again</button> : <><i className="spin-b" /> Asking for gold and fund prices</>}</p> : empty && !r.shares.count && !draft ? (
        <Standby sight="orbits" title="Put one thing in" actions={<>{(["bank", "fd", "fund", "gold", "device", "insurance", "sub"] as const).map((k) => <button key={k} className="act" onClick={() => setDraft({ kind: k })}>{kindAt(k)!.label}</button>)}</>}>Deposits grow, phones lose value and gold follows its price without you touching them. Give it dates too, and you hear before a warranty or a policy runs out.</Standby>
      ) : (
        <>
          <div className="as-top">
            <Box className="as-sky">
              <Vault of={stood} on={on} look={look} open={pick} />
              <ul className="as-legend">{GROUPS.filter((g) => g.id !== "cover" && g.id !== "regular" && r.byGroup[g.id]).map((g) => <li key={g.id}><button aria-pressed={look === g.id} onClick={() => setLook(look === g.id ? null : g.id)}><span>{g.title}</span><b className={g.id === "owed" ? "dn" : ""}>{short(Math.abs(r.byGroup[g.id]))}</b><i><u style={{ width: `${(Math.abs(r.byGroup[g.id]) / Math.max(1, r.own, r.owed)) * 100}%` }} className={g.id === "owed" ? "dn" : ""} /></i></button></li>)}</ul>
            </Box>
            <div className="pg-stack">
              <Box title="Dates" n={r.due.length ? `${r.due.length}` : undefined}>
                {r.due.length ? <ol className="as-dates">{r.due.slice(0, 12).map((d) => (
                  <li key={`${d.item}${d.what}`} className={d.late ? "late" : d.days <= 14 ? "near" : ""}>
                    <button onClick={() => pick(d.item)}><b>{d.name}</b> {d.what}</button><span>{sayDays(d.days)}</span>
                    <small>{day(d.on)}{d.amount ? `, ${rupees(d.amount)}` : ""}</small>
                    {DONE[d.what] && (d.late || d.days <= 30) && <button className="act" onClick={() => void settle(d)}><Check aria-hidden /> {DONE[d.what]}</button>}
                  </li>
                ))}</ol> : <p className="as-note">No dates yet. Give a device its warranty or a policy its renewal and it turns up here, and on your phone before it matters.</p>}
              </Box>
              {past.length > 1 && <Box title="Net worth" n={`${past.length} days`}><Lines height={150} label={`From ${short(first.net)} to ${short(r.net)}`} say={short} sets={[{ name: "", v: past.map((x) => x.net) }]} /></Box>}
              {!!f.data?.spotted.length && <Box title="Charging you, not written down"><ul className="as-spot">{f.data.spotted.map((s) => <li key={s.name}><span>{s.name}, {rupees(s.amount)}</span><button className="act" onClick={() => setDraft({ kind: "sub", name: s.name, monthly: s.amount })}>Add</button></li>)}</ul></Box>}
            </div>
          </div>

          <div className="as-groups">
            {GROUPS.map((g) => {
              const list = r.items.filter((x) => kindAt(x.kind)!.group === g.id), shares = g.id === "invested" && r.shares.count > 0;
              if (!list.length && !shares) return null;
              const total = g.id === "regular" ? `${rupees(list.reduce((a, x) => a + perMonth(x), 0))} a month` : g.id === "cover" ? short(r.cover) : short(Math.abs(r.byGroup[g.id]));
              return (
                <Box key={g.id} title={g.title} n={total}>
                  <ul className="as-list">
                    {shares && <li><Link href="/portfolio"><b>Shares</b><span>{r.shares.count} on the portfolio page{r.shares.atCost ? `, ${r.shares.atCost} at what you paid, no price just now` : ""}{r.shares.missing ? `, ${r.shares.missing} not counted until the exchange rate is back` : ""}</span></Link><p><b>{rupees(r.shares.now)}</b><Gain now={r.shares.now} cost={r.shares.cost} /></p></li>}
                    {list.map((x) => <Row key={x.id} x={x} on={on === x.id} edit={() => setDraft(x)} drop={() => void drop(x)} hover={setOn} />)}
                  </ul>
                </Box>
              );
            })}
          </div>
          {r.items.some((x) => x.kind === "gold") && <p className="as-note">Gold is the world price in rupees, before import duty, GST and making charges. A shop here asks more.</p>}
        </>
      )}
    </div>
  );
}

function Gain({ now, cost }: { now: number; cost: number | null }) {
  if (!cost) return null;
  const p = ((now - cost) / cost) * 100;
  return <span className={p > 0.05 ? "up" : p < -0.05 ? "dn" : ""}>{p > 0 ? "+" : p < 0 ? "−" : ""}{Math.abs(p).toFixed(1)}%</span>;
}

function Row({ x, on, edit, drop, hover }: { x: Register["items"][number]; on: boolean; edit: () => void; drop: () => void; hover: (id: string | null) => void }) {
  const [sure, setSure] = useState(false), k = kindAt(x.kind)!, flat = k.group === "regular" || k.group === "cover";
  const facts = [x.kind === "gold" ? `${x.qty} g, ${x.purity} carat` : x.kind === "insurance" ? `covers ${short(x.cover ?? 0)}` : k.label, x.where, x.worth.how, x.note].filter(Boolean).join(". ");
  return (
    <li id={`as-${x.id}`} className={on ? "on" : ""} onPointerEnter={() => hover(x.id)} onPointerLeave={() => hover(null)}>
      <div><b>{x.name}</b><span>{facts}</span></div>
      <p><b>{flat ? rupees(x.monthly ?? 0) : rupees(Math.abs(x.worth.now))}</b>{flat ? <span>{x.every === 1 ? "a month" : x.every === 12 ? "a year" : `every ${x.every} months`}</span> : k.group !== "things" && k.group !== "owed" ? <Gain now={x.worth.now} cost={x.worth.cost} /> : x.kind === "loan" ? <span>of {short(x.value ?? 0)}</span> : x.worth.cost ? <span>paid {rupees(x.worth.cost)}</span> : null}</p>
      <div className="as-do">{sure ? <><button className="act" onClick={drop}>Remove</button><button className="act" onClick={() => setSure(false)}>Keep</button></> : <><button className="act icon" onClick={edit} aria-label={`Change ${x.name}`}><Pencil aria-hidden /></button><button className="act icon" onClick={() => setSure(true)} aria-label={`Remove ${x.name}`}><Trash2 aria-hidden /></button></>}</div>
    </li>
  );
}
