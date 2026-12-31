"use client";

import { Lines } from "@/components/skeleton";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ExternalLink, FolderGit2, Pencil, Plus, Radar, Trash2 } from "lucide-react";
import { Box, PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { notesSince, SORTS, type Card, type Reason, type Work } from "@/core/products";
import { agoSaid, agoShort } from "@/lib/ago";
import { ask } from "@/lib/ask";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { toast } from "@/lib/toast";
import { Board } from "./board";
import { Import, ProductForm, type Draft } from "./forms";
import { Hologram } from "./hologram";
import "./products.css";

const visit = (id: string) => window.history.pushState(null, "", `/products?p=${encodeURIComponent(id)}`);
const s = (n: number, w: string) => `${n.toLocaleString("en-IN")} ${w}${n === 1 ? "" : "s"}`;

export function ProductsView() {
  const f = useFeed<Card[]>("/api/products", { everyMs: 180_000, scopes: ["products"] });
  const at = useSearchParams(), want = at.get("p"), adding = at.get("add");
  const [draft, setDraft] = useState<Draft | null>(null), [bring, setBring] = useState(false), [hover, setHover] = useState<string | null>(null), [looking, setLooking] = useState(false), [coming, setComing] = useState<string | null>(null);
  useEffect(() => { if (adding) { setDraft({ name: adding === "1" ? undefined : adding }); window.history.replaceState(null, "", "/products"); } }, [adding]);
  // Just added and not in the list yet. Falling back to the first product here
  // would put whatever is typed next on the wrong one.
  const all = f.data, found = all?.find((c) => c.id === want), late = !!want && want === coming && !found;
  const on = found ?? (late ? null : all?.[0]) ?? null;

  const send = async (b: object, say?: string): Promise<boolean> => {
    try { await ask("/api/products", b); if (say) toast(on?.name ?? "Products", say); notifyDataChanged("products"); return true; } catch (e) { sound.error(); toast("That wasn't saved", (e as Error).message); return false; }
  };
  const remove = async (id: string, name: string) => {
    const ok = await fetch(`/api/products?id=${encodeURIComponent(id)}`, { method: "DELETE" }).then((r) => r.json()).then((r) => r.ok, () => false);
    toast(name, ok ? "Removed. It's in the bin for 30 days." : "That didn't work. It's still here."); if (ok) { setComing(null); notifyDataChanged("products"); } else sound.error();
  };
  const look = async () => {
    setLooking(true);
    try { const r = await ask<{ looked: number; down: number }>("/api/products", { action: "look" }); toast("Looked", r.looked ? `${r.looked - r.down} of ${r.looked} answering.` : "Nothing live has an address to look at."); if (r.down) sound.alert(); else sound.chime(); notifyDataChanged("products"); } catch (e) { toast("Couldn't look", (e as Error).message); } finally { setLooking(false); }
  };

  const trades = !!on && (on.price !== undefined || on.sort === "goods" || on.moves.length > 0);
  const live = all?.filter((c) => c.stage === "live").length ?? 0, down = all?.filter((c) => c.uptime?.up === false) ?? [], open = all?.reduce((a, c) => a + c.work.filter((w) => w.what !== "release" && w.lane !== "done").length, 0) ?? 0, made = all?.reduce((a, c) => a + c.trading.revenue30, 0) ?? 0;
  return (
    <div className="pg pd">
      <PageHead
        title={!all ? (f.failed ? "The products couldn't be read" : "Lighting the bench") : !all.length ? "Nothing on the bench" : down.length ? `${down.map((c) => c.name).join(" and ")} ${down.length === 1 ? "is" : "are"} down` : live ? `${s(live, "product")} out there` : `${s(all.length, "product")} on the bench`}
        facts={all?.length ? [open > 0 && `${s(open, "thing")} to do`, made > 0 && `${rupees(made)} sold in 30 days`, all.length > live && `${all.length - live} not live`] : []}
      >
        {!!all?.some((c) => c.url && c.stage === "live") && <button className="act" disabled={looking} onClick={() => void look()}>{looking ? <i className="spin-b" /> : <Radar aria-hidden />} Check they&apos;re up</button>}
        <button className="act" onClick={() => { setBring(true); setDraft(null); }}><FolderGit2 aria-hidden /> From GitHub</button>
        <button className="act go" onClick={() => { setDraft({}); setBring(false); }}><Plus aria-hidden /> Add a product</button>
      </PageHead>

      {draft && <ProductForm key={draft.id ?? "new"} draft={draft} close={() => setDraft(null)} saved={(name, id) => { toast(name, draft.id ? "Changed." : "On the bench."); setDraft(null); setComing(id); visit(id); notifyDataChanged("products"); }} />}
      {bring && <Import have={new Set(all?.flatMap((c) => (c.repo ? [c.repo.toLowerCase()] : [])))} close={() => setBring(false)} done={(n) => { toast("From GitHub", `${s(n, "product")} brought in.`); setBring(false); notifyDataChanged("products"); }} />}

      {!all || late ? <p className="waiting">{f.failed ? <button className="act" onClick={() => notifyDataChanged("products")}>Try again</button> : <><Lines label="Reading the bench" /></>}</p> : !on ? !draft && !bring && (
        <Standby sight="gyro" title="What do you run?" actions={<><button className="act go" onClick={() => setDraft({})}>Add one by hand</button><button className="act" onClick={() => setBring(true)}>Bring in repositories</button></>}>An app, a shop item, a service, a course. Each gets a board, its sales and stock, release notes, and a check that it still answers.</Standby>
      ) : (
        <>
          {all.length > 1 && <nav className="pd-roster" aria-label="Products">{all.map((c) => <button key={c.id} aria-current={c === on ? "true" : undefined} onClick={() => { visit(c.id); sound.tick(); }}><b>{c.name}</b><span className={c.flags[0]?.late ? "dn" : ""}>{c.flags[0]?.text ?? (c.trading.sold30 ? `${c.trading.sold30} sold this month` : c.stage)}</span>{c.uptime && <i className={c.uptime.up ? "up" : "down"} aria-label={c.uptime.up ? "Answering" : "Down"} />}</button>)}</nav>}
          <div className="pd-top">
            <Box className="pd-stage"><Hologram of={on} hover={hover} open={(id) => { setHover(id); document.querySelector(".pd-lanes li.on")?.scrollIntoView({ block: "center", behavior: "smooth" }); }} /></Box>
            <About key={on.id} of={on} edit={() => { setDraft(on); setBring(false); window.scrollTo({ top: 0 }); }} remove={() => void remove(on.id, on.name)} />
          </div>
          <Board key={`b${on.id}`} of={on} hover={hover} setHover={setHover} put={(w: Partial<Work>) => send({ action: "work", ...w })} drop={(w) => void remove(w.id, w.title)} />
          <div className={trades ? "pg-half" : "pg-stack"}>
            {trades && <Till key={`t${on.id}`} of={on} send={send} />}
            <Ship key={`s${on.id}`} of={on} send={send} />
          </div>
        </>
      )}
    </div>
  );
}

function About({ of: c, edit, remove }: { of: Card; edit: () => void; remove: () => void }) {
  const [sure, setSure] = useState(false), t = c.trading, u = c.uptime;
  return (
    <Box className="pd-about">
      <header><h2>{c.name}</h2><button className="act icon" onClick={edit} aria-label={`Change ${c.name}`}><Pencil aria-hidden /></button><button className="act icon" onClick={() => setSure(true)} aria-label={`Remove ${c.name}`}><Trash2 aria-hidden /></button></header>
      {sure && <p className="pd-sure">Take {c.name} off the bench? <button className="act" onClick={remove}>Remove</button><button className="act" onClick={() => setSure(false)}>Keep</button></p>}
      <p className="pd-note">{c.about ? `${c.about} ` : ""}{SORTS.find((x) => x.id === c.sort)!.label}, {c.stage}.</p>
      {c.flags.length > 0 && <ul className="pd-flags">{c.flags.map((x) => <li key={x.text} className={x.late ? "dn" : ""}>{x.text}</li>)}</ul>}
      <dl>
        {t.stock !== null && <div><dt>In stock</dt><dd><b>{t.stock}</b>{t.daysLeft !== null && t.stock > 0 && <small>lasts about {s(t.daysLeft, "day")}</small>}</dd></div>}
        {t.sold > 0 && <div><dt>Sold in all</dt><dd>{t.sold.toLocaleString("en-IN")}<small>{rupees(t.revenue)}</small></dd></div>}
        {t.margin !== null && <div><dt>Kept of each {rupees(c.price ?? 0)}</dt><dd className={t.margin < 0 ? "dn" : ""}>{rupees((c.price ?? 0) - (c.cost ?? 0))}<small>{t.margin.toFixed(0)}% margin</small></dd></div>}
        {c.facts && <div><dt>Last pushed</dt><dd>{agoSaid(c.facts.pushed)}<small>{[c.facts.language, `${s(c.facts.issues, "open issue")} on GitHub`].filter(Boolean).join(", ")}</small></dd></div>}
        {(c.shipped || c.facts?.release) && <div><dt>Last release</dt><dd>{c.shipped?.title ?? c.facts!.release!.name}<small>{agoSaid(c.shipped?.done ?? c.facts?.release?.at)}</small></dd></div>}
        {u && <div><dt>Answering</dt><dd className={u.up ? "" : "dn"}>{u.up ? `in ${u.ms} ms` : `no, for ${agoShort(u.since)}`}<small>{u.share === 100 ? "every time" : `${u.share.toFixed(1)}%`} in {s(u.pings.length, "check")}</small></dd></div>}
      </dl>
      {u && <div className="pd-pings" role="img" aria-label={`${u.pings.filter((p) => p.up).length} of ${u.pings.length} checks answered`}>{u.pings.map((p) => <i key={p.at} className={p.up ? "" : "x"} style={{ height: `${p.up ? 25 + 75 * Math.min(1, p.ms / Math.max(1, ...u.pings.map((q) => q.ms))) : 100}%` }} />)}</div>}
      <div className="pd-links">{c.url && <a className="act" href={c.url} target="_blank" rel="noreferrer noopener"><ExternalLink aria-hidden /> Open it</a>}{c.repo && <a className="act" href={`https://github.com/${c.repo}`} target="_blank" rel="noreferrer noopener"><FolderGit2 aria-hidden /> Code</a>}</div>
    </Box>
  );
}

const VERBS: Record<Reason, string> = { sale: "Sold", restock: "Came in", return: "Came back", count: "Counted" };
function Till({ of: c, send }: { of: Card; send: (b: object, say?: string) => Promise<boolean> }) {
  const goods = c.sort === "goods", [why, setWhy] = useState<Reason>("sale"), [qty, setQty] = useState("1"), [price, setPrice] = useState(""), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  const top = Math.max(1, ...c.trading.days.map((d) => d.qty)), kinds: Reason[] = goods ? ["sale", "restock", "return", "count"] : ["sale", "return"];
  const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); if (await send({ action: "move", product: c.id, reason: why, qty, price: price || undefined, note: note || undefined }, `${VERBS[why]} ${qty}.`)) { setQty("1"); setNote(""); setPrice(""); sound.chime(); } setBusy(false); };
  return (
    <Box title={goods ? "Sales and stock" : "Sales"} n={c.trading.sold30 ? `${rupees(c.trading.revenue30)} in 30 days` : "nothing in 30 days"} className="pd-till">
      <div className="pd-days" role="img" aria-label={`${c.trading.sold30} sold in the last 30 days`}>{c.trading.days.map((d) => <i key={d.day} title={`${d.day}: ${d.qty}`} style={{ height: `${d.qty ? 8 + (d.qty / top) * 92 : 2}%` }} className={d.qty ? "" : "none"} />)}</div>
      <form onSubmit={(e) => void go(e)}>
        <div className="pick" role="group" aria-label="What happened">{kinds.map((k) => <button key={k} type="button" aria-pressed={why === k} onClick={() => setWhy(k)}>{VERBS[k]}</button>)}</div>
        <label>{why === "count" ? "On the shelf" : "How many"}<input className="fld" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, ""))} required /></label>
        {(why === "sale" || why === "return") && <label>Each, ₹<input className="fld" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={c.price !== undefined ? String(c.price) : "0"} /></label>}
        <label className="grow">Note<input className="fld" value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="optional" /></label>
        <button className="act go" disabled={busy || !qty}>Log it</button>
      </form>
      {c.moves.length > 0 && <ul className="pd-moves">{c.moves.slice(0, 7).map((m) => <li key={m.id}><span>{VERBS[m.reason]}{m.note ? `, ${m.note}` : ""}</span><b>{m.qty > 0 ? "+" : "−"}{Math.abs(m.qty)}</b><span>{m.price !== undefined && m.reason !== "restock" ? rupees(m.price * Math.abs(m.qty)) : ""}</span><span>{agoShort(m.at)}</span></li>)}</ul>}
    </Box>
  );
}

function Ship({ of: c, send }: { of: Card; send: (b: object, say?: string) => Promise<boolean> }) {
  const notes = useMemo(() => notesSince(c.work, c.shipped?.done ?? null), [c]), [version, setVersion] = useState(""), [busy, setBusy] = useState(false), past = c.work.filter((w) => w.what === "release").sort((a, b) => (b.done ?? b.at).localeCompare(a.done ?? a.at));
  const go = async (e: FormEvent) => { e.preventDefault(); setBusy(true); if (await send({ action: "work", product: c.id, what: "release", title: version, version }, `${version} is out.`)) { setVersion(""); sound.success(); } setBusy(false); };
  return (
    <Box title="Releases" n={c.shipped ? `${c.shipped.title}, ${agoSaid(c.shipped.done)}` : "none yet"} className="pd-ship">
      {notes ? <><pre>{notes}</pre><button className="act" onClick={() => void navigator.clipboard.writeText(notes).then(() => toast("Release notes", "Copied."), () => toast("Release notes", "The browser wouldn't let me copy them."))}>Copy the notes</button></> : <p className="pd-note">Finish something on the board and the notes for the next release write themselves here.</p>}
      <form onSubmit={(e) => void go(e)}><label>Call it<input className="fld" value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v1.2" required maxLength={30} /></label><button className="act go" disabled={busy || !version.trim()}>Mark as released</button></form>
      {past.length > 0 && <ol className="pd-moves">{past.slice(0, 5).map((r) => <li key={r.id}><span>{r.title}</span><span>{new Date(r.done ?? r.at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</span></li>)}</ol>}
    </Box>
  );
}
