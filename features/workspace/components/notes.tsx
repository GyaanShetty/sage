"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { Standby } from "@/components/standby";
import { fmt } from "@/lib/config";
import { docText } from "@/lib/doc-text";
import { toast } from "@/lib/toast";
import { NoteEditor } from "./note-editor";
import type { NoteRow } from "./workspace-view";

/**
 * Notes, or journal days: the list on one side, the open one on the other.
 *
 * The same view for both. A journal is a note with a date, and the days before
 * today used to have no way in at all.
 */
export function Notes({ kind, notes, setNotes, openId, setOpenId }: {
  kind: "doc" | "journal"; notes: NoteRow[]; setNotes: (f: (p: NoteRow[]) => NoteRow[]) => void; openId: string | null; setOpenId: (id: string | null) => void;
}) {
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const all = useMemo(() => notes.filter((n) => n.kind === kind).map((n) => ({ n, text: docText(n.content) })), [notes, kind]);
  const word = q.trim().toLowerCase();
  const shown = all.filter(({ n, text }) => !word || `${n.title}\n${text}`.toLowerCase().includes(word));
  const open = all.find(({ n }) => n.id === openId)?.n ?? null;

  const add = useCallback(async () => {
    setBusy(true);
    const j = await fetch("/api/note", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(kind === "journal" ? { journal: true } : {}) }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!j?.ok) { toast(kind === "journal" ? "Could not open today" : "Could not start a note", "Check the connection and try again."); return; }
    const row: NoteRow = { updatedAt: new Date().toISOString(), ...j.data };
    setNotes((p) => (p.some((n) => n.id === row.id) ? p : [row, ...p]));
    setOpenId(row.id);
  }, [kind, setNotes, setOpenId]);

  // The journal opens on today, whether or not anything is in it yet.
  useEffect(() => { if (kind === "journal" && !openId) void add(); }, [kind, openId, add]);

  // Beside a list there is room for a page, so the newest one is on it.
  const newest = all[0]?.n.id;
  useEffect(() => { if (kind === "doc" && !openId && newest && matchMedia("(min-width: 861px)").matches) setOpenId(newest); }, [kind, openId, newest, setOpenId]);

  const remove = async (n: NoteRow) => {
    const r = await fetch(`/api/note/${n.id}`, { method: "DELETE" }).catch(() => null);
    if (!r?.ok) { toast("Not deleted", "Check the connection and try again."); return; }
    if (openId === n.id) setOpenId(null);
    setNotes((p) => p.filter((x) => x.id !== n.id));
    toast("Note deleted", "It stays in the trash for 30 days.");
  };

  const change = useCallback((p: { title?: string; content?: JSONContent }) => {
    setNotes((list) => list.map((n) => (n.id === openId ? { ...n, ...p } : n)));
  }, [openId, setNotes]);

  if (kind === "doc" && !all.length) {
    return (
      <Standby sight="plotter" title="No notes yet" actions={<button className="act go" onClick={add} disabled={busy}><Plus size={14} /> Write one</button>}>
        Or type “note” and a thought in the Core, from any page.
      </Standby>
    );
  }
  return (
    <div className="ws-notes" data-open={open ? "" : undefined}>
      <aside className="pg-box">
        <div className="ws-find">
          <input className="fld" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={kind === "journal" ? "Find a day" : "Find a note"} aria-label={kind === "journal" ? "Find a day" : "Find a note"} />
          <button className="act" onClick={add} disabled={busy}>{kind === "journal" ? "Today" : <><Plus size={14} /> New</>}</button>
        </div>
        <ul>
          {shown.map(({ n, text }) => (
            <li key={n.id}>
              <button type="button" aria-current={n.id === openId || undefined} onClick={() => setOpenId(n.id)}>
                <b>{n.title || "Untitled"}</b><time dateTime={n.updatedAt}>{fmt(n.updatedAt, { day: "numeric", month: "short" })}</time>
                <span>{text.replace(/\s+/g, " ").slice(0, 120) || "Empty"}</span>
              </button>
              <button type="button" className="ws-x" onClick={() => remove(n)} aria-label={`Delete ${n.title || "this note"}`}><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
        {!shown.length && <p className="ws-none">{word ? `Nothing with “${q.trim()}” in it.` : "Nothing here yet."}</p>}
      </aside>
      <section className="pg-box">
        {open
          ? <><button type="button" className="act ws-back" onClick={() => setOpenId(null)}>All {kind === "journal" ? "days" : "notes"}</button><NoteEditor key={open.id} noteId={open.id} initialTitle={open.title} initialContent={open.content} onChange={change} /></>
          : <p className="ws-none">{kind === "journal" ? "Opening today" : "Pick one to read or change it."}</p>}
      </section>
    </div>
  );
}
