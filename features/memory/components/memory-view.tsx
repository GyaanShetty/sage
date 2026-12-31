"use client";

import { PageHead } from "@/components/page";
import { Standby } from "@/components/standby";
import { useCallback, useEffect, useState } from "react";
import { DriftPanel } from "./drift-panel";
import { useRouter } from "next/navigation";
import { Check, Pencil, Pin, Plus, Sparkles, Trash2, X } from "lucide-react";
import { readJson } from "@/lib/share";
import "../memory.css";
import { cn } from "@/lib/utils";

export interface MemoryItem {
  id: string;
  type: string;
  content: string;
  confidence: number;
  importance: number;
  createdAt: string;
  accessCount?: number;
  lastAccessedAt?: string | null;
  sourceType?: string;
}

interface Sweep {
  at?: string;
  scanned?: number;
  expired?: number;
  duplicates?: number;
  stale?: number;
  conflicts?: number;
}

const TYPES = ["all", "fact", "preference", "goal", "routine", "skill", "relationship", "episode"];
const EDIT_TYPES = TYPES.filter((t) => t !== "all");
const PIN_AT = 0.9;
const PAGE = 60;

export function MemoryView({ memories, retired = 0 }: { memories: MemoryItem[]; retired?: number }) {
  const [filter, setFilter] = useState("all");
  const [find, setFind] = useState("");
  const [shown, setShown] = useState(PAGE);
  const router = useRouter();

  // Add composer
  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [newType, setNewType] = useState("fact");
  const [busy, setBusy] = useState(false);

  // Inline edit
  const [editId, setEditId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editType, setEditType] = useState("fact");

  const nudge = () => window.dispatchEvent(new CustomEvent("sage:memory-updated"));

  // Consolidation: what the last sweep did, and the ability to run one.
  const [sweep, setSweep] = useState<Sweep | null>(null);
  const [sweeping, setSweeping] = useState(false);

  const loadSweep = useCallback(async () => {
    const j = await readJson("/api/memory/consolidate").catch(() => null);
    setSweep(j?.ok ? (j.data as Sweep | null) : null);
  }, []);
  useEffect(() => { void loadSweep(); }, [loadSweep]);

  const consolidate = async () => {
    if (sweeping) return;
    setSweeping(true);
    const j = await fetch("/api/memory/consolidate", { method: "POST" }).then((r) => r.json()).catch(() => null);
    setSweeping(false);
    if (j?.ok) setSweep({ at: new Date().toISOString(), ...j.data });
    router.refresh();
    nudge();
  };

  const pinnedFirst = [...memories].sort(
    (a, b) => (b.importance >= PIN_AT ? 1 : 0) - (a.importance >= PIN_AT ? 1 : 0),
  );
  const wanted = find.trim().toLowerCase();
  const matching = pinnedFirst.filter((m) => (filter === "all" || m.type === filter) && (!wanted || m.content.toLowerCase().includes(wanted)));
  const visible = matching.slice(0, shown);
  const tally = (t: string) => (t === "all" ? memories.length : memories.filter((m) => m.type === t).length);
  const swept = sweep?.at && [
    sweep.duplicates && `${sweep.duplicates} duplicate`, sweep.conflicts && `${sweep.conflicts} conflicting`,
    sweep.stale && `${sweep.stale} stale`, sweep.expired && `${sweep.expired} expired`,
  ].filter(Boolean).join(", ");

  const add = async () => {
    const content = newText.trim();
    if (!content || busy) return;
    setBusy(true);
    await fetch("/api/memory", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content, type: newType }),
    });
    setBusy(false);
    setNewText("");
    setAdding(false);
    router.refresh();
    nudge();
  };

  const startEdit = (m: MemoryItem) => {
    setEditId(m.id);
    setEditText(m.content);
    setEditType(m.type);
  };

  const saveEdit = async () => {
    if (!editId || !editText.trim()) return;
    setBusy(true);
    await fetch(`/api/memory/${editId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ content: editText.trim(), type: editType }),
    });
    setBusy(false);
    setEditId(null);
    router.refresh();
    nudge();
  };

  const togglePin = async (m: MemoryItem) => {
    const importance = m.importance >= PIN_AT ? 0.5 : 1;
    await fetch(`/api/memory/${m.id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ importance }),
    });
    router.refresh();
  };

  const forget = async (id: string) => {
    await fetch(`/api/memory/${id}`, { method: "DELETE" });
    router.refresh();
    nudge();
  };

  return (
    <div className="pg">
        <PageHead
          title={memories.length ? `${memories.length} thing${memories.length === 1 ? "" : "s"} known about you` : "Nothing remembered yet"}
          facts={[
            retired > 0 && `${retired} retired`,
            sweep?.at && `Last swept ${new Date(sweep.at).toLocaleDateString("en-GB", { month: "short", day: "numeric" })}${swept ? `: ${swept} let go` : ", nothing to let go"}`,
          ]}
        >
          <input className="fld" value={find} onChange={(e) => { setFind(e.target.value); setShown(PAGE); }} placeholder="Find" aria-label="Find a memory" />
          <button onClick={consolidate} disabled={sweeping} title="Retire duplicates, contradictions and memories that have gone stale" className="act">
            {sweeping ? <i className="spin-b" /> : <Sparkles aria-hidden />} Tidy up
          </button>
          <button onClick={() => setAdding((a) => !a)} className="act go" aria-expanded={adding}><Plus aria-hidden /> Add</button>
        </PageHead>

        {adding && (
          <div className="mem-new">
            <textarea className="fld" value={newText} onChange={(e) => setNewText(e.target.value)} rows={2} autoFocus aria-label="What to remember"
              placeholder="Something worth remembering, like: I train Muay Thai on Tuesdays and Thursdays." />
            <select className="fld" value={newType} onChange={(e) => setNewType(e.target.value)} aria-label="Kind">
              {EDIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <button onClick={add} disabled={busy || !newText.trim()} className="act go">{busy ? <i className="spin-b" /> : <Check aria-hidden />} Remember</button>
          </div>
        )}

        {memories.length > 0 && (
          <div className="pick" role="group" aria-label="Kind of memory" style={{ alignSelf: "flex-start" }}>
            {TYPES.filter((t) => tally(t) > 0).map((t) => (
              <button key={t} onClick={() => { setFilter(t); setShown(PAGE); }} aria-pressed={filter === t}>
                {t[0].toUpperCase() + t.slice(1)} <b>{tally(t)}</b>
              </button>
            ))}
          </div>
        )}

        {!visible.length && (
          <Standby sight="plotter" title={memories.length ? "Nothing matches" : "A blank mind"} actions={memories.length ? <button className="act" onClick={() => { setFind(""); setFilter("all"); }}>Show everything</button> : <button className="act go" onClick={() => setAdding(true)}>Tell it something</button>}>
            {memories.length ? "No memory has those words in it." : "Talk to SAGE and it starts remembering, or tell it something now."}
          </Standby>
        )}

        <div className="pg-cards" hidden={!visible.length}>
          {visible.map((m) => {
            const pinned = m.importance >= PIN_AT;
            if (editId === m.id) return (
              <article key={m.id} className="mem">
                <textarea className="fld" value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} autoFocus aria-label="Memory" />
                <div className="mem-edit">
                  <select className="fld" value={editType} onChange={(e) => setEditType(e.target.value)} aria-label="Kind">
                    {EDIT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <button onClick={saveEdit} disabled={busy} className="act go"><Check aria-hidden /> Save</button>
                  <button onClick={() => setEditId(null)} className="act icon" aria-label="Cancel"><X aria-hidden /></button>
                </div>
              </article>
            );
            return (
              <article key={m.id} className={cn("mem", pinned && "pinned")}>
                <p>{m.content}</p>
                <footer>
                  <b>{m.type}</b>
                  <span>{new Date(m.createdAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "2-digit" })}</span>
                  {/* A memory SAGE leans on, told apart from one it has never reached for. */}
                  <span>{m.accessCount ? `used ${m.accessCount}×` : "never used"}</span>
                  <span>
                    <button onClick={() => togglePin(m)} aria-pressed={pinned} aria-label={pinned ? "Unpin" : "Pin"} title={pinned ? "Unpin" : "Pin"}><Pin size={14} /></button>
                    <button onClick={() => startEdit(m)} aria-label="Edit" title="Edit"><Pencil size={14} /></button>
                    <button onClick={() => forget(m.id)} aria-label="Forget" title="Forget"><Trash2 size={14} /></button>
                  </span>
                </footer>
              </article>
            );
          })}
        </div>
        {matching.length > shown && (
          <button className="act" style={{ alignSelf: "center" }} onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, matching.length - shown)} more of {matching.length - shown}</button>
        )}

        {/* Attention over months: the thing you cannot see about yourself
            from inside a list of individual memories. */}
        <DriftPanel />
    </div>
  );
}
