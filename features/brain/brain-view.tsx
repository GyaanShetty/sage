"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Copy, Download, FileText, FolderInput, LayoutDashboard, LayoutGrid, Pin, PinOff, Plus, Search, Sparkles, Trash2, Upload, Waypoints, X } from "lucide-react";
import type { JSONContent } from "@tiptap/react";
import { Lines } from "@/components/skeleton";
import { backlinks, key, mentions, namesIn, noteEntry, seek, TEMPLATES, titles, webOf, type Dot, type Entry } from "@/core/brain";
import { docToMd, type Doc } from "@/core/brain/md";
import type { Sketch } from "@/core/board/starts";
import type { BoardDoc, BoardSummary } from "@/core/board/types";
import { Boards } from "@/features/board/board-index";
import { agoSaid } from "@/lib/ago";
import { tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { sound } from "@/lib/sound";
import { toast } from "@/lib/toast";
import { Words } from "./doc-view";
import { NoteEditor, type EditorHandle } from "./editor";
import { readNote, type Note } from "./note";
import { tell, useBrain } from "./use-brain";
import { WebView } from "./web";
import "@/components/page.css";
import "./brain.css";

const ICON = { note: FileText, day: CalendarDays, board: LayoutDashboard } as const;
const phone = () => matchMedia("(max-width: 860px)").matches;

/** A month of days, with the written ones filled in. */
function Month({ days, on, onDay }: { days: Map<string, string>; on?: string; onDay: (id: string | null, day: string) => void }) {
  const today = tzDay(), [m, setM] = useState(today.slice(0, 7)), [y, mo] = m.split("-").map(Number);
  const first = (new Date(Date.UTC(y, mo - 1, 1)).getUTCDay() + 6) % 7, n = new Date(Date.UTC(y, mo, 0)).getUTCDate(), name = new Date(Date.UTC(y, mo - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const step = (by: number) => setM(new Date(Date.UTC(y, mo - 1 + by, 1)).toISOString().slice(0, 7));
  return (
    <div className="bn-month">
      <header><button onClick={() => step(-1)} aria-label="Month before"><ChevronLeft aria-hidden /></button><span>{name}</span><button onClick={() => step(1)} aria-label="Month after" disabled={m >= today.slice(0, 7)}><ChevronRight aria-hidden /></button></header>
      <div>{Array.from({ length: first }, (_, i) => <i key={i} />)}{Array.from({ length: n }, (_, i) => {
        const d = `${m}-${String(i + 1).padStart(2, "0")}`, id = days.get(d);
        return <button key={d} className={`${id ? "has" : ""}${d === today ? " now" : ""}${d === on ? " on" : ""}`} disabled={!id && d !== today} onClick={() => onDay(id ?? null, d)} aria-label={`${i + 1} ${name}${id ? ", written" : ""}`}>{i + 1}</button>;
      })}</div>
    </div>
  );
}

function Fold({ name, n, start = true, children, act }: { name: string; n?: number; start?: boolean; children: ReactNode; act?: ReactNode }) {
  const at = `brain-fold:${name}`, [open, setOpen] = useState(start);
  useEffect(() => { try { const v = localStorage.getItem(at); if (v) setOpen(v === "1"); } catch { /* private window */ } }, [at]);
  return (
    <section className="bn-fold">
      <header><button aria-expanded={open} onClick={() => { setOpen(!open); try { localStorage.setItem(at, open ? "0" : "1"); } catch { /* private window */ } }}><ChevronRight aria-hidden /><span>{name}</span>{n !== undefined && <small>{n}</small>}</button>{act}</header>
      {open && children}
    </section>
  );
}

/** A question put to the notes. */
function AskBar({ onOpen }: { onOpen: (id: string, what: Entry["what"]) => void }) {
  const [q, setQ] = useState(""), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ answer: string; from: { id: string; title: string; what: Entry["what"] }[] } | null>(null);
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (q.trim().length < 2 || busy) return;
    setBusy(true); setSaid(null);
    const j = await fetch("/api/brain/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ q }) }).then((r) => r.json()).catch(() => null);
    setBusy(false); setSaid(j?.ok ? j.data : { answer: j?.error ?? "It didn't answer. Try it again.", from: [] });
  };
  return (
    <div className="bn-ask">
      {(said || busy) && <div className="bn-said" aria-live="polite">{busy ? <p><i className="spin-b" aria-hidden /> Reading your notes</p> : <><button className="bn-x" onClick={() => setSaid(null)} aria-label="Close the answer"><X aria-hidden /></button><p>{said!.answer}</p>{said!.from.length > 0 && <div>{said!.from.map((f) => { const I = ICON[f.what]; return <button key={f.id} className="bn-chip" onClick={() => onOpen(f.id, f.what)}><I aria-hidden /> {f.title}</button>; })}</div>}</>}</div>}
      <form onSubmit={go}><Sparkles aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask your notes" aria-label="Ask your notes" maxLength={600} /><button className="act go" disabled={busy || q.trim().length < 2}>Ask</button></form>
    </div>
  );
}

/**
 * The second brain: every note, day and board, and what joins them.
 *
 * The list on the left, the thing itself in the middle, what is around it on
 * the right. With nothing open the middle is the whole web.
 */
export function BrainView({ initial, boards }: { initial: Entry[] | null; boards: (BoardSummary & { sketch: Sketch | null })[] }) {
  const { all: got, put, failed } = useBrain(initial), all = useMemo(() => got ?? [], [got]);
  const params = useSearchParams(), router = useRouter(), id = params.get("n"), wall = params.get("v") === "boards";
  const [q, setQ] = useState(""), [at, setAt] = useState(0), [note, setNote] = useState<Note | "gone" | null>(null), [turn, setTurn] = useState(0), [busy, setBusy] = useState(false), [fresh, setFresh] = useState<string | null>(null);
  const [show, setShow] = useState({ tags: true, days: true, missing: true }), [making, setMaking] = useState(false), [more, setMore] = useState(false);
  const ed = useRef<EditorHandle>(null), find = useRef<HTMLInputElement>(null), files = useRef<HTMLInputElement>(null);

  const names = useMemo(() => titles(all), [all]), me = all.find((e) => e.id === id) ?? null;
  const nameList = useMemo(() => [...names.values()].map((e) => e.title), [names]), tags = useMemo(() => { const n = new Map<string, number>(); for (const e of all) for (const t of e.tags) n.set(t, (n.get(t) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]); }, [all]), tagList = useMemo(() => tags.map(([t]) => t), [tags]);
  const go = useCallback((to: string | null, v?: "boards") => { window.history.pushState(null, "", to ? `/board?n=${encodeURIComponent(to)}` : v ? "/board?v=boards" : "/board"); setMaking(false); }, []);
  const openIt = useCallback((to: string, what: Entry["what"]) => { if (what === "board") router.push(`/board/${to}`); else go(to); }, [go, router]);
  const bad = (why?: string) => toast("That did not go through", why ?? "Check the connection and try again.");

  // The one that is open, read whole: the list only has its words.
  useEffect(() => {
    let off = false; setNote(null);
    if (id) void readNote(id).then((n) => { if (!off) setNote(n ?? "gone"); });
    return () => { off = true; };
  }, [id, turn]);

  // Started without a connection, on a day that already had a note. It went into that one.
  useEffect(() => { const f = (e: Event) => { const { from, to } = (e as CustomEvent<{ from: string; to: string }>).detail; put(from, null); if (id === from) go(to); }; window.addEventListener("sage:note-moved", f); return () => window.removeEventListener("sage:note-moved", f); }, [id, go, put]);

  const took = useCallback((n: Note, folder = "") => { put(n.id, { ...noteEntry(n as never), folder }); setFresh(n.id); go(n.id); notifyDataChanged("notes"); }, [put, go]);
  const make = useCallback(async (title: string, md = "", folder = "") => {
    setBusy(true); const r = await tell<Note>({ op: "add", title, md, folder }); setBusy(false);
    if (r.ok) { sound.tick(); setQ(""); took(r.data!, folder); } else bad(r.error);
  }, [took]);
  const day = useCallback(async () => { setBusy(true); const r = await tell<Note>({ op: "today" }); setBusy(false); if (r.ok) took(r.data!); else bad(r.error); }, [took]);
  const follow = useCallback((title: string) => { const e = names.get(key(title)); if (e) openIt(e.id, e.what); else void make(title); }, [names, openIt, make]);

  // From a shortcut or an old link: today's page, or a clean one.
  const began = useRef(false), wants = params.get("today") ? "today" : params.get("new") ? "new" : "";
  useEffect(() => { if (!wants || began.current) return; began.current = true; if (wants === "today") void day(); else void make(params.get("title") ?? "Untitled"); }, [wants, day, make, params]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "o") { e.preventDefault(); find.current?.focus(); find.current?.select(); } };
    window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f);
  }, []);

  const change = useCallback((content: JSONContent) => {
    if (!me) return;
    put(me.id, { ...noteEntry({ id: me.id, title: me.title, kind: me.what === "day" ? "journal" : "doc", content, updatedAt: new Date().toISOString(), journalDate: me.day }), folder: me.folder, pinned: me.pinned });
  }, [me, put]);
  const rename = async (to: string) => {
    if (!me || !to.trim() || to.trim() === me.title) return;
    await ed.current?.flush();
    const r = await tell<{ title: string; changed: string[] }>({ op: "rename", id: me.id, title: to });
    if (!r.ok) return bad(r.error);
    put(me.id, { ...me, title: r.data!.title, at: new Date().toISOString() }); notifyDataChanged("notes");
    if (r.data!.changed.length) toast("Renamed", `The link in ${r.data!.changed.length} other note${r.data!.changed.length === 1 ? "" : "s"} went with it.`);
  };
  const shelve = async (by: { folder?: string; pinned?: boolean }) => { if (!me) return; const was = me; put(me.id, { ...me, ...by, at: new Date().toISOString() }); const r = await tell({ op: "shelve", id: me.id, ...by }); if (!r.ok) { put(was.id, was); bad(r.error); } else notifyDataChanged("notes"); };
  const remove = async () => {
    if (!me) return;
    await ed.current?.flush();
    const r = await fetch(`/api/note/${me.id}`, { method: "DELETE" }).then((x) => x.json()).catch(() => null);
    if (!r?.ok) return bad(r?.error);
    put(me.id, null); go(null); notifyDataChanged("notes"); toast("Note deleted", "It stays in the trash for 30 days.");
  };
  const join = async (where: Entry, title: string) => {
    if (where.id === id) await ed.current?.flush();
    const r = await tell<{ joined: boolean }>({ op: "join", id: where.id, title });
    if (!r.ok || !r.data?.joined) return bad(r.error ?? "The words have changed since. Nothing was joined.");
    sound.tick(); put(where.id, { ...where, links: [...where.links, title], at: new Date().toISOString() }); notifyDataChanged("notes");
    if (where.id === id) setTurn((t) => t + 1);
  };
  const pinUp = async (board: string) => {
    if (!me) return;
    const d = await fetch(`/api/board/${board}`).then((r) => r.json()).catch(() => null) as { ok?: boolean; data?: BoardDoc } | null;
    if (!d?.ok || !d.data) return bad();
    if (d.data.nodes.some((n) => n.note === me.id)) return toast("Already there", `It is on "${d.data.title}".`);
    const right = d.data.nodes.length ? Math.max(...d.data.nodes.map((n) => n.x + n.w)) + 60 : 0, top = d.data.nodes.length ? Math.min(...d.data.nodes.map((n) => n.y)) : 0;
    const r = await fetch(`/api/board/${board}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...d.data, nodes: [...d.data.nodes, { id: crypto.randomUUID(), kind: "note", note: me.id, text: me.title, x: right, y: top, w: 320, h: 260 }] }) }).then((x) => x.json()).catch(() => null);
    if (r?.ok) { notifyDataChanged("boards"); toast("On the board", `"${me.title}" is on "${d.data.title}".`); } else bad(r?.error);
  };
  const bring = async (list: FileList) => {
    const md = [...list].filter((f) => /\.(md|markdown|txt)$/i.test(f.name) && !/(^|\/)\./.test(f.webkitRelativePath || f.name) && f.size < 400_000);
    if (!md.length) return toast("No notes in there", "It reads .md and .txt files.");
    setBusy(true); let added = 0, skipped = 0, batch: { path: string; text: string }[] = [], size = 0;
    const send = async () => { if (!batch.length) return true; const r = await tell<{ added: number; skipped: number }>({ op: "import", files: batch }); batch = []; size = 0; if (!r.ok) { bad(r.error); return false; } added += r.data!.added; skipped += r.data!.skipped; return true; };
    for (const f of md) {
      // A picked folder is the vault itself, so its own name is not a folder in here.
      const path = f.webkitRelativePath ? f.webkitRelativePath.split("/").slice(1).join("/") : f.name, text = await f.text();
      if ((batch.length >= 150 || size + text.length > 1_500_000) && !(await send())) break;
      batch.push({ path, text }); size += text.length;
    }
    await send(); setBusy(false); notifyDataChanged("notes");
    toast(`${added} note${added === 1 ? "" : "s"} brought in`, skipped ? `${skipped} left out: empty, or the name was taken.` : undefined);
  };

  const hits = useMemo(() => (q.trim() ? seek(all, q) : []), [all, q]), exact = names.has(key(q)) || q.trim().startsWith("#"), on = Math.min(at, hits.length - (exact ? 1 : 0));
  const web = useMemo(() => webOf(all, show), [all, show]), around = useMemo(() => (me ? webOf(all, { round: me.id }) : null), [all, me]);
  const refs = useMemo(() => (me ? backlinks(all, me, names) : []), [all, me, names]), loose = useMemo(() => (me ? mentions(all, me) : []), [all, me]), could = useMemo(() => (me ? namesIn(all, me) : []), [all, me]);
  const notes = all.filter((e) => e.what === "note"), folders = useMemo(() => [...new Set(all.filter((e) => e.what === "note" && e.folder).map((e) => e.folder))].sort((a, b) => a.localeCompare(b)), [all]), free = notes.filter((e) => !e.folder), walls = all.filter((e) => e.what === "board"), pins = all.filter((e) => e.pinned);
  const days = useMemo(() => new Map(all.filter((e) => e.day).map((e) => [e.day!, e.id])), [all]);
  const dot = (d: Dot) => { if (d.what === "tag") { setQ(d.label); if (phone()) go(null); } else if (d.what === "missing") void make(d.label); else openIt(d.id, d.what); };

  const row = (e: Entry, said?: string, i?: number) => {
    const I = ICON[e.what];
    return <li key={e.id} className={`${e.id === id ? "on" : ""}${i !== undefined && i === on ? " hot" : ""}`}><Link href={e.what === "board" ? `/board/${e.id}` : `/board?n=${e.id}`} aria-current={e.id === id ? "page" : undefined} onClick={(ev) => { if (ev.metaKey || ev.ctrlKey || ev.shiftKey || e.what === "board") return; ev.preventDefault(); go(e.id); }}><I aria-hidden /><span>{e.title}</span>{e.boxes[1] > 0 && <small>{e.boxes[0]}/{e.boxes[1]}</small>}{said && <em>{said}</em>}</Link></li>;
  };
  const enter = (e: FormEvent) => { e.preventDefault(); const h = hits[on]; if (h) { setQ(""); openIt(h.e.id, h.e.what); } else if (q.trim() && !exact) void make(q.trim()); };

  return (
    <div className={`bn${id ? " open" : wall ? " wall" : ""}`}>
      <aside className="bn-side" aria-label="Everything in it">
        <form className="bn-find" onSubmit={enter} role="search">
          <Search aria-hidden /><input ref={find} value={q} onChange={(e) => { setQ(e.target.value); setAt(0); }} onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setAt(Math.max(0, Math.min(hits.length - (exact ? 1 : 0), on + (e.key === "ArrowDown" ? 1 : -1)))); } else if (e.key === "Escape") setQ(""); }} placeholder="Find or start a note" aria-label="Find or start a note" title="Ctrl or ⌘ and O" />
          {q && <button type="button" className="bn-x" onClick={() => setQ("")} aria-label="Clear"><X aria-hidden /></button>}
        </form>
        <div className="bn-new">
          <button className="act" onClick={() => setMaking(!making)} aria-expanded={making} disabled={busy}><Plus aria-hidden /> Note</button>
          <button className="act" onClick={() => void day()} disabled={busy}><CalendarDays aria-hidden /> Today</button>
          <button className={`act${wall ? " on" : ""}`} onClick={() => go(null, wall ? undefined : "boards")} aria-pressed={wall}><LayoutGrid aria-hidden /> Boards</button>
        </div>
        {making && <div className="bn-temps" role="group" aria-label="Start from">{TEMPLATES.map((t) => <button key={t.id} disabled={busy} onClick={() => void make(t.title, t.md)}>{t.name}</button>)}</div>}
        <nav className="bn-tree" aria-label="Notes">
          {q.trim() ? (
            <ul>{hits.map((h, i) => row(h.e, h.said, i))}{!exact && <li className={on === hits.length ? "hot" : ""}><button onClick={() => void make(q.trim())} disabled={busy}><Plus aria-hidden /><span>Start “{q.trim()}”</span></button></li>}{exact && !hits.length && <li className="bn-none">Nothing has that tag.</li>}</ul>
          ) : !got ? <div className="bn-none">{failed ? "Your notes could not be read. They are asked for again by themselves." : <Lines n={7} label="Opening your notes" />}</div> : (
            <>
              {pins.length > 0 && <Fold name="Pinned"><ul>{pins.map((e) => row(e))}</ul></Fold>}
              {folders.map((f) => { const l = notes.filter((e) => e.folder === f); return <Fold key={f} name={f} n={l.length} start={false} act={<button className="bn-x" onClick={() => void make("Untitled", "", f)} aria-label={`New note in ${f}`} title="New note here"><Plus aria-hidden /></button>}><ul>{l.map((e) => row(e))}</ul></Fold>; })}
              <Fold name="Notes" n={free.length}>{free.length ? <ul>{(more ? free : free.slice(0, 30)).map((e) => row(e))}{free.length > 30 && !more && <li><button onClick={() => setMore(true)}><span>{free.length - 30} more</span></button></li>}</ul> : <p className="bn-none">None yet. Type a name above and press Enter.</p>}</Fold>
              {walls.length > 0 && <Fold name="Boards" n={walls.length}><ul>{walls.slice(0, 12).map((e) => row(e))}</ul></Fold>}
              <Fold name="Days" n={days.size}><Month days={days} on={me?.day} onDay={(d) => (d ? go(d) : void day())} /></Fold>
              {tags.length > 0 && <Fold name="Tags" n={tags.length}><div className="bn-tags">{tags.slice(0, 40).map(([t, n]) => <button key={t} className="bn-chip" onClick={() => setQ(`#${t}`)}>#{t} <small>{n}</small></button>)}</div></Fold>}
            </>
          )}
        </nav>
        <footer>
          <button onClick={() => files.current?.click()} disabled={busy} title="A folder of .md files, such as an Obsidian vault"><Upload aria-hidden /> Bring in a vault</button>
          <a href="/api/brain/export" download><Download aria-hidden /> Take it all</a>
          <input ref={(el) => { files.current = el; el?.setAttribute("webkitdirectory", ""); }} type="file" multiple hidden aria-hidden tabIndex={-1} onChange={(e) => { if (e.target.files?.length) void bring(e.target.files); e.target.value = ""; }} />
        </footer>
      </aside>

      <section className="bn-main" aria-label={me?.title ?? (wall ? "Boards" : "Everything, joined")}>
        {id ? (
          <>
            <header className="bn-h">
              <button className="act icon" onClick={() => go(null)} aria-label="Back to all of it" title="Back to all of it"><ArrowLeft aria-hidden /></button>
              <span>{me ? me.what === "day" ? "Days" : me.folder || "Notes" : ""}</span>
              {me && note !== "gone" && (
                <>
                  <button className="act icon" onClick={() => void shelve({ pinned: !me.pinned })} aria-pressed={me.pinned} aria-label={me.pinned ? "Unpin" : "Pin"} title={me.pinned ? "Unpin" : "Pin"}>{me.pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}</button>
                  {me.what === "note" && <label className="act icon" title="Move to a folder"><FolderInput aria-hidden /><select value={me.folder} aria-label="Folder" onChange={(e) => { const v = e.target.value === "+" ? prompt("Name the folder. Use / for one inside another.", "") : e.target.value; if (v !== null) void shelve({ folder: v.trim() }); }}><option value="">No folder</option>{folders.map((f) => <option key={f}>{f}</option>)}<option value="+">New folder</option></select></label>}
                  {walls.length > 0 && <label className="act icon" title="Put it on a board"><LayoutDashboard aria-hidden /><select value="" aria-label="Put it on a board" onChange={(e) => { if (e.target.value) void pinUp(e.target.value); }}><option value="">Put it on a board</option>{walls.map((w) => <option key={w.id} value={w.id}>{w.title}</option>)}</select></label>}
                  <button className="act icon" aria-label="Copy as Markdown" title="Copy as Markdown" onClick={async () => { await ed.current?.flush(); const n = await readNote(me.id); if (n) { await navigator.clipboard.writeText(docToMd(n.content as Doc)).then(() => toast("Copied as Markdown"), () => bad("The browser did not allow copying.")); } }}><Copy aria-hidden /></button>
                  <button className="act icon" onClick={() => void remove()} aria-label="Delete this note" title="Delete"><Trash2 aria-hidden /></button>
                </>
              )}
            </header>
            {note === "gone" ? <div className="bn-page"><p className="k-note">That note is not here any more. It may be in the trash.</p></div> : !note || !me ? <div className="bn-page"><Lines n={6} label="Opening it" /></div> : (
              <div className="bn-page">
                {me.what === "day" ? <h1>{me.title}</h1> : <><h1 className="sr-only">{me.title}</h1><input key={`${me.id}${me.title}`} className="bn-title" defaultValue={me.title === "Untitled" ? "" : me.title} placeholder="Untitled" aria-label="Title" autoFocus={fresh === me.id && /^(untitled|new |meeting|lecture)/i.test(me.title)} maxLength={120} onBlur={(e) => void rename(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); (document.querySelector(".bn-page .bn-doc") as HTMLElement | null)?.focus(); } }} /></>}
                <NoteEditor key={`${note.id}${turn}`} ref={ed} note={note} names={nameList} tags={tagList} auto={me.what === "day" && fresh === me.id} onLink={follow} onTag={(t) => setQ(`#${t}`)} onChange={change} />
              </div>
            )}
          </>
        ) : wall ? <Boards initial={boards} /> : (
          <>
            {got && !all.length ? <div className="bn-empty"><Waypoints aria-hidden /><h1>Nothing in it yet</h1><p>Write a note, name another inside it with [[double brackets]], and the two are joined. Do it a few times and this turns into a map of what you know.</p><div><button className="act go" onClick={() => void day()} disabled={busy}>Start with today</button><button className="act" onClick={() => files.current?.click()} disabled={busy}>Bring in a vault</button></div></div>
              : all.length > 0 && <WebView web={web} onOpen={dot} label={`${web.dots.length} things joined by ${web.ties.length} lines`} />}
            {all.length > 0 && <header className="bn-over"><h1>{`${notes.length} note${notes.length === 1 ? "" : "s"}, ${web.ties.length} link${web.ties.length === 1 ? "" : "s"}`}</h1><div className="pick" role="group" aria-label="Show">{([["tags", "Tags"], ["days", "Days"], ["missing", "Unwritten"]] as const).map(([k, l]) => <button key={k} aria-pressed={show[k]} onClick={() => setShow({ ...show, [k]: !show[k] })}>{l}</button>)}</div></header>}
            {all.length > 0 && <AskBar onOpen={openIt} />}
          </>
        )}
      </section>

      {me && around && note !== "gone" && (
        <aside className="bn-by" aria-label="Around it">
          <div className="bn-near"><WebView web={around} here={me.id} onOpen={dot} label={`What ${me.title} touches: ${Math.max(0, around.dots.length - 1)} things`} /></div>
          <section><h2>Linked from <small>{refs.length}</small></h2>{refs.length ? <ul>{refs.map((r) => <li key={r.from.id}><button onClick={() => openIt(r.from.id, r.from.what)}><b>{r.from.title}</b>{r.said ? <span><Words text={r.said} /></span> : <span>On this board</span>}</button></li>)}</ul> : <p className="k-note">Nothing points here yet.</p>}</section>
          {could.length > 0 && <section><h2>Named here, not joined</h2><ul className="bn-join">{could.map((e) => <li key={e.id}><span>{e.title}</span><button className="act" onClick={() => void join(me, e.title)}>Join</button></li>)}</ul></section>}
          {loose.length > 0 && <section><h2>Named elsewhere</h2><ul className="bn-join">{loose.map((r) => <li key={r.from.id}><span><button onClick={() => go(r.from.id)}>{r.from.title}</button><small>{r.said}</small></span>{r.from.what === "note" && <button className="act" onClick={() => void join(r.from, me.title)}>Join</button>}</li>)}</ul></section>}
          <p className="k-note">{[`${me.text.split(/\s+/).filter(Boolean).length} words`, me.boxes[1] ? `${me.boxes[0]} of ${me.boxes[1]} done` : "", `changed ${agoSaid(me.at)}`].filter(Boolean).join(", ")}</p>
        </aside>
      )}
    </div>
  );
}
