"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, FileText, Globe, Plus, Search, X } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { seek, type Entry } from "@/core/brain";
import type { Doc } from "@/core/brain/md";
import { DocView } from "@/features/brain/doc-view";
import { readNote, type Note } from "@/features/brain/note";
import { tell } from "@/features/brain/use-brain";
import { notifyDataChanged, useLive } from "@/lib/live";

// The writing part comes only when a note is opened to be written in.
const NoteEditor = dynamic(() => import("@/features/brain/editor").then((m) => m.NoteEditor), { ssr: false });

/** A note standing on the board. It is the note, not a copy: written in one place, it changes in both. */
export function NoteCard({ id, typed, onLink }: { id: string; typed?: JSONContent; onLink: (title: string) => void }) {
  const [note, setNote] = useState<Note | null | "gone">(null);
  useLive(async () => { const n = await readNote(id); setNote((had) => n ?? (had && had !== "gone" ? had : "gone")); }, { everyMs: 5 * 60_000, scopes: ["notes"] });
  if (!note) return <p className="bd-wait">Opening</p>;
  if (note === "gone") return <p className="bd-wait">This note is not here any more.</p>;
  const doc = (typed ?? note.content) as Doc, empty = !doc?.content?.some((c) => c.content?.length || c.type === "horizontalRule");
  return <div className="bd-doc"><h3>{note.title}</h3>{empty ? <p className="bd-wait">Nothing written yet. Double-click to write.</p> : <DocView doc={doc} onLink={onLink} />}</div>;
}

export function LinkCard({ url }: { url: string }) {
  let host = url, path = "";
  try { const u = new URL(url); host = u.hostname.replace(/^www\./, ""); path = decodeURIComponent(u.pathname + u.search).replace(/\/$/, ""); } catch { /* shown as it was typed */ }
  return <a className="bd-link" href={/^https?:/i.test(url) ? url : undefined} target="_blank" rel="noreferrer noopener" draggable={false} onPointerDown={(e) => e.stopPropagation()}><Globe aria-hidden /><b>{host}</b><span>{path}</span></a>;
}

/** Which note to put down: one that is there, or a new one by that name. */
export function NotePicker({ all, onPick, onClose }: { all: Entry[] | null; onPick: (id: string, title: string) => void; onClose: () => void }) {
  const [q, setQ] = useState(""), [at, setAt] = useState(0), [busy, setBusy] = useState(false), [bad, setBad] = useState("");
  const notes = (all ?? []).filter((e) => e.what !== "board"), hits = q.trim() ? seek(notes, q).map((h) => h.e).slice(0, 8) : notes.slice(0, 8), fresh = !!q.trim() && !hits.some((h) => h.title.toLowerCase() === q.trim().toLowerCase());
  const make = async () => { if (busy) return; setBusy(true); const r = await tell<Note>({ op: "add", title: q.trim() }); setBusy(false); if (r.ok) { notifyDataChanged("notes"); onPick(r.data!.id, r.data!.title); } else setBad(r.error ?? "It was not made. Try it again."); };
  const most = hits.length - (fresh ? 0 : 1);
  return (
    <div className="bd-pick" role="dialog" aria-label="Put a note on the board" onPointerDown={(e) => e.stopPropagation()}>
      <form onSubmit={(e) => { e.preventDefault(); const h = hits[at]; if (h) onPick(h.id, h.title); else if (fresh) void make(); }}><Search aria-hidden /><input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, Math.min(most, at + (e.key === "ArrowDown" ? 1 : -1)))); } }} placeholder="Find a note, or name a new one" aria-label="Find a note, or name a new one" /><button type="button" onClick={onClose} aria-label="Close"><X aria-hidden /></button></form>
      <ul>
        {!all && <li className="bd-wait">Opening your notes</li>}
        {hits.map((h, i) => <li key={h.id}><button className={i === at ? "on" : ""} onClick={() => onPick(h.id, h.title)}><FileText aria-hidden /><span>{h.title}</span></button></li>)}
        {fresh && <li><button className={at === hits.length ? "on" : ""} disabled={busy} onClick={() => void make()}><Plus aria-hidden /><span>New note “{q.trim()}”</span></button></li>}
      </ul>
      {bad && <p role="alert">{bad}</p>}
    </div>
  );
}

/** A note opened beside the board, to write in without leaving it. */
export function NotePane({ id, all, onLink, onType, onClose }: { id: string; all: Entry[] | null; onLink: (title: string) => void; onType: (c: JSONContent) => void; onClose: () => void }) {
  const [note, setNote] = useState<Note | null | "gone">(null), wrote = useRef(false);
  const names = useRef<string[]>([]), tags = useRef<string[]>([]), [, ready] = useState(0);
  useEffect(() => { names.current = (all ?? []).filter((e) => e.what !== "day").map((e) => e.title); tags.current = [...new Set((all ?? []).flatMap((e) => e.tags))]; ready((n) => n + 1); }, [all]);
  useEffect(() => { let off = false; setNote(null); void readNote(id).then((n) => { if (!off) setNote(n ?? "gone"); }); return () => { off = true; if (wrote.current) { wrote.current = false; setTimeout(() => notifyDataChanged("notes"), 900); } }; }, [id]);
  return (
    <aside className="bd-pane" aria-label="The note" onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.stopPropagation()}>
      <header><b>{note && note !== "gone" ? note.title : ""}</b><Link className="act icon" href={`/board?n=${id}`} aria-label="Open it in the brain" title="Open it in the brain"><ArrowUpRight aria-hidden /></Link><button className="act icon" onClick={onClose} aria-label="Close" title="Close"><X aria-hidden /></button></header>
      <div>{note === "gone" ? <p className="k-note">That note is not here any more.</p> : note && <NoteEditor key={note.id} note={note} names={names.current} tags={tags.current} auto onLink={onLink} onChange={(c) => { wrote.current = true; onType(c); }} />}</div>
    </aside>
  );
}
