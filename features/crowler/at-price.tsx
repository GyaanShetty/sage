"use client";

import { useState, type FormEvent } from "react";
import { Bell, X } from "lucide-react";
import { useFeed } from "@/lib/feed";
import { notifyDataChanged } from "@/lib/live";
import { rupees } from "@/lib/money";
import { sound } from "@/lib/sound";
import { call } from "./say";

interface Alert { id: string; symbol: string; kind: string; condition: string; value: number; enabled: boolean; description: string }

/** "Tell me when it gets to 1,400." Whether that is up or down is plain from where it is now. */
export function AtPrice({ symbol, price }: { symbol: string; price: number }) {
  const f = useFeed<Alert[]>("/api/portfolio/alerts", { scopes: ["alerts"] });
  const [at, setAt] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const mine = (f.data ?? []).filter((a) => a.kind === "stock" && a.symbol === symbol), n = Number(at.replace(/[₹,\s]/g, ""));
  const ok = n > 0 && n !== price, away = ok ? (n / price - 1) * 100 : 0;
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!ok || busy) return;
    setBusy(true); setErr("");
    try { await call("/api/portfolio/alerts", { symbol, kind: "stock", condition: n > price ? "above" : "below", value: n, once: true }); setAt(""); sound.chime(); notifyDataChanged("alerts"); } catch { setErr("Not saved. Try again."); } finally { setBusy(false); }
  };
  const drop = async (id: string) => {
    const r = await fetch(`/api/portfolio/alerts?id=${id}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null);
    setErr(r?.ok ? "" : "Not removed. Try again."); if (r?.ok) { sound.tick(); notifyDataChanged("alerts"); }
  };
  return (
    <form className="cw-at" onSubmit={send}>
      <label htmlFor="cw-at">Tell me when it gets to</label>
      <div><input id="cw-at" className="fld" inputMode="decimal" value={at} onChange={(e) => setAt(e.target.value)} placeholder={rupees(Math.round(price * 0.9))} /><button className="act" disabled={!ok || busy}><Bell aria-hidden /> {ok ? `${Math.abs(away).toFixed(1)}% ${away > 0 ? "up" : "down"} from here` : "Set it"}</button></div>
      {mine.map((a) => <button key={a.id} type="button" className="act" onClick={() => void drop(a.id)} aria-label={`Stop: ${a.condition === "above" ? "rises" : "falls"} to ${a.value}`}>{!a.enabled ? "Got to" : a.condition === "above" ? "Rises to" : a.condition === "below" ? "Falls to" : a.description} {["above", "below"].includes(a.condition) ? rupees(a.value, 2) : ""} <X aria-hidden /></button>)}
      {err && <p className="k-err" role="alert">{err}</p>}
    </form>
  );
}
