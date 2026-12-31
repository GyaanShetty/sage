"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Box } from "@/components/page";
import { Metric } from "./metric";
import { rupees } from "@/lib/money";
import { cn } from "@/lib/utils";
import { readJson } from "@/lib/share";

/**
 * The shadow book.
 *
 * Everyone is sure the trades they skipped would have won; almost nobody
 * checks, because nothing records a trade that never happened. This records it
 * at the price you would have paid and scores the ghost later.
 */

interface Trade {
  id: string; symbol: string; side: "buy" | "short"; price: number; size: number;
  thesis: string; whyNot: string; at: string;
  markPrice: number | null; pnl: number | null; pnlPct: number | null; days: number;
  closedAt?: string | null;
}
interface Summary { trades: Trade[]; netPnl: number; wouldHaveWon: number; scored: number; verdict: string }


export function ShadowPanel() {
  const [s, setS] = useState<Summary | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [d, setD] = useState({ symbol: "", side: "buy", price: "", size: "", thesis: "", whyNot: "" });

  const load = useCallback(async () => {
    const j = await readJson("/api/shadow").catch(() => null);
    if (j?.ok) setS(j.data);
  }, []);
  useEffect(() => { void load(); }, [load]);

  const add = async () => {
    if (!d.symbol.trim() || !d.price || !d.size || busy) return;
    setBusy(true);
    const j = await fetch("/api/shadow", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ ...d, price: Number(d.price), size: Number(d.size) }),
    }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (j?.ok) { setS(j.data); setD({ symbol: "", side: d.side, price: "", size: "", thesis: "", whyNot: "" }); setOpen(false); }
  };

  const remove = async (id: string) => {
    const j = await fetch(`/api/shadow?id=${id}`, { method: "DELETE" }).then((r) => r.json()).catch(() => null);
    if (j?.ok) setS(j.data);
  };

  return (
    <Box className="bk-w4">
      <div className="pg-box-h pp-bar">
        <h2>Trades you skipped</h2>
        <button onClick={() => setOpen((o) => !o)} className="act" aria-expanded={open}>{open ? <X aria-hidden /> : <Plus aria-hidden />} {open ? "Never mind" : "Log one"}</button>
      </div>
      {s && s.scored > 0
        ? <div className="pp-metrics"><Metric k={s.netPnl >= 0 ? "Missed" : "Saved"} v={rupees(Math.abs(s.netPnl))} sub={`${s.wouldHaveWon} of ${s.scored} would have won`} /></div>
        : <p className="pp-dim">The ones you thought about and left alone, scored against what the price did next.</p>}

      {open && (
        <div className="pp-form">
          <input value={d.symbol} onChange={(e) => setD({ ...d, symbol: e.target.value })} placeholder="Symbol" />
          <select aria-label="Which way" value={d.side} onChange={(e) => setD({ ...d, side: e.target.value })}>
            <option value="buy">buy</option><option value="short">short</option>
          </select>
          <input value={d.price} onChange={(e) => setD({ ...d, price: e.target.value })} placeholder="Price you'd have paid" type="number" />
          <input value={d.size} onChange={(e) => setD({ ...d, size: e.target.value })} placeholder="Size" type="number" step="any" />
          <input value={d.thesis} onChange={(e) => setD({ ...d, thesis: e.target.value })} placeholder="Why you were tempted" />
          <input value={d.whyNot} onChange={(e) => setD({ ...d, whyNot: e.target.value })} placeholder="Why you didn't" />
          <button onClick={() => void add()} disabled={busy} className="act go">
            {busy ? <i className="spin-b" /> : <Plus className="size-3.5" />} Log it
          </button>
        </div>
      )}

      {s && s.scored > 0 && <p className="pp-dim">{s.verdict}</p>}

      {s && s.trades.length > 0 && (
        <div className="sh-list">
          {s.trades.map((t) => (
            <div key={t.id} className="sh-row">
              <span className={cn("sh-side", t.side)}>{t.side}</span>
              <span className="sh-sym">{t.symbol}</span>
              <span className="sh-px">{t.price.toLocaleString()} → {t.markPrice?.toLocaleString() ?? "—"}</span>
              <span className={cn("sh-pnl", t.pnl !== null && (t.pnl > 0 ? "missed" : "saved"))}>
                {t.pnl === null ? "unpriced" : `${rupees(t.pnl)}${t.pnlPct !== null ? ` · ${t.pnlPct.toFixed(0)}%` : ""}`}
              </span>
              <span className="sh-why" title={`${t.thesis}${t.whyNot ? ` — didn't because: ${t.whyNot}` : ""}`}>
                {t.whyNot || t.thesis}
              </span>
              <span className="sh-age">{t.days}d</span>
              <button onClick={() => void remove(t.id)} className="bk-x" aria-label="Remove" title="Remove"><Trash2 className="size-3.5" /></button>
            </div>
          ))}
        </div>
      )}
    </Box>
  );
}
