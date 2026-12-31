"use client";

import NextLink from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, Plug, Plus, Send, Unplug } from "lucide-react";
import { APPS, appOf, type AppId, type Link } from "@/core/connect/apps";
import { sound } from "@/lib/sound";
import { call } from "./call";
import { APP_ICON } from "./icons";

const HOME = [["google", "Google", "Mail and calendar"], ["ticktick", "TickTick", "Tasks, both ways"], ["spotify", "Spotify", "What is playing"], ["outlook", "Outlook", "Mail and calendar"]] as const;

export function Apps({ links, services, waitFor }: { links: Link[]; services: string[]; waitFor: () => void }) {
  const router = useRouter(), [at, setAt] = useState<AppId>(() => APPS.find((a) => !links.some((l) => l.app === a.id))?.id ?? "telegram"), panel = useRef<HTMLDivElement>(null);
  const waiting = links.some((l) => l.open);
  // Pressing Start happens in another app, so this side has to look.
  useEffect(() => { if (!waiting) return; const t = setInterval(() => { if (!document.hidden) router.refresh(); }, 3000); return () => clearInterval(t); }, [waiting, router]);
  const pick = (id: AppId) => { sound.tick(); setAt(id); if (innerWidth < 1000) requestAnimationFrame(() => panel.current?.scrollIntoView({ behavior: "smooth", block: "start" })); };
  return <>
    {links.length > 0 && <section><div className="k-h"><h2>Connected</h2></div><ul className="au-links">{links.map((l) => <Joined key={l.id} l={l} />)}</ul></section>}
    <div className="au-two">
      <section><div className="k-h"><h2>Send to an app</h2><span>No developer account needed</span></div>
        <ul className="au-apps">{APPS.map((a) => { const Icon = APP_ICON[a.id], has = links.filter((l) => l.app === a.id).length; return <li key={a.id}><button type="button" aria-pressed={at === a.id} onClick={() => pick(a.id)}><Icon aria-hidden /><span><b>{a.name}</b><small>{a.does}</small></span>{has > 0 && <Check aria-label="Connected" />}</button></li>; })}</ul>
      </section>
      <div className="au-panel" ref={panel}><Join key={at} id={at} links={links} /></div>
    </div>
    <div className="au-two">
      <section className="au-in"><div className="k-h"><h2>Let an app start something</h2></div>
        <p>Any app that can call a web address can set off an automation: a Google Form, a Zap, Home Assistant, a shortcut on your phone. Each automation has its own address, so one app never opens the rest.</p>
        <button type="button" className="act go" onClick={waitFor}><Plus aria-hidden />Make an address</button>
      </section>
      <section><div className="k-h"><h2>Signed in from Settings</h2><NextLink href="/settings">Settings<ArrowUpRight aria-hidden /></NextLink></div>
        <ul className="au-home">{HOME.map(([id, name, what]) => <li key={id}><b>{name}</b><span>{what}</span>{services.includes(id) ? <em>Connected</em> : <NextLink href="/settings">Connect</NextLink>}</li>)}</ul>
      </section>
    </div>
  </>;
}

function Joined({ l }: { l: Link }) {
  const router = useRouter(), Icon = APP_ICON[l.app], [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const test = async () => { setBusy(true); setSaid(null); const r = await call(`/api/connect/${l.id}`, "POST"); setBusy(false); setSaid({ ok: r.ok, text: r.ok ? "Sent. Have a look." : r.error ?? "It didn't go." }); if (r.ok) sound.blip(); router.refresh(); };
  const drop = async () => { if (!confirm(`Disconnect ${l.name}? Automations that send there will stop at that step.`)) return; const r = await call(`/api/connect/${l.id}`, "DELETE"); if (!r.ok) setSaid({ ok: false, text: r.error ?? "That did not work." }); router.refresh(); };
  const bad = said ? !said.ok : !!l.lastError || !l.readable;
  return (
    <li><Icon aria-hidden /><span><b>{l.name}</b><small>{l.hint}</small></span>
      <p className={bad ? "bad" : undefined} role="status">{said?.text ?? (!l.readable ? "The key can't be read any more. Connect it again." : l.lastError ? `Last time: ${l.lastError}` : l.open ? "Waiting for you to press Start in the chat." : l.lastOkAt || said ? "Working" : "Ready")}</p>
      {l.open ? <a className="act go" href={l.open} target="_blank" rel="noreferrer"><Send aria-hidden />Open the chat</a> : <button type="button" className="act" onClick={() => void test()} disabled={busy || !l.ready}>{busy ? <i className="spin-b" /> : <Send aria-hidden />}Send a test</button>}
      {l.app === "email" ? <span /> : <button type="button" className="act icon" onClick={() => void drop()} aria-label={`Disconnect ${l.name}, ${l.hint}`} title="Disconnect"><Unplug aria-hidden /></button>}
    </li>
  );
}

function Join({ id, links }: { id: AppId; links: Link[] }) {
  const a = appOf(id), router = useRouter(), [v, setV] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [bad, setBad] = useState<string | null>(null), [done, setDone] = useState<Link | null>(null);
  const go = async () => {
    setBusy(true); setBad(null);
    const r = await call("/api/connect", "POST", { app: id, fields: v });
    setBusy(false);
    if (!r.ok) { setBad(r.error ?? "That did not connect."); return; }
    // The key has no reason to stay on the page once it has been taken.
    setV({}); setDone(r.data as Link); sound.blip(); router.refresh();
  };
  const Icon = APP_ICON[id];
  return (
    <section className="au-join">
      <h2><Icon aria-hidden />{a.name}</h2>
      <ol>{a.how.map((h) => <li key={h}>{h}</li>)}</ol>
      {a.note && <p className="k-note">{a.note}</p>}
      {a.link && <a className="act" href={a.link.href} target="_blank" rel="noreferrer">{a.link.text}<ArrowUpRight aria-hidden /></a>}
      <form onSubmit={(e) => { e.preventDefault(); void go(); }}>
        {a.fields.map((f) => <label key={f.key}><span>{f.label}</span><input className="fld" type={f.secret ? "password" : "text"} required value={v[f.key] ?? ""} placeholder={f.hint} autoComplete="off" spellCheck={false} onChange={(e) => { setV({ ...v, [f.key]: e.target.value }); setBad(null); setDone(null); }} /></label>)}
        <button className="act go" disabled={busy}>{busy ? <i className="spin-b" /> : <Plug aria-hidden />}{busy ? "Checking it" : "Connect"}</button>
        <p role="status">{bad ? <span className="bad">{bad}</span> : done ? (done.open && !links.find((l) => l.id === done.id)?.ready ? <a href={done.open} target="_blank" rel="noreferrer">Now open the chat and press Start</a> : `${a.name} is connected.`) : "Checked first, then locked away. It is never shown again."}</p>
      </form>
    </section>
  );
}
