"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Highlighter, List, MessageSquareQuote, Minus, Moon, NotebookPen, Plus, Search, Sparkles, Trash2, WalletCards, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { flow, placeOf, seekIn, strips, type Book, type Hit, type Mark, type Strip } from "@/core/reader";
import { askSage } from "@/features/ask/store";
import { notifyDataChanged } from "@/lib/live";
import { readJson } from "@/lib/share";
import { contents, draw, openPdf, pageOf, textOf, type Doc, type Line } from "./engine";
import { bytesOf, tell } from "./file";

const LEFT = (id: string) => `sage-reader-${id}`, NIGHT = "sage-reader-night", ZOOMS = [0.5, 0.65, 0.8, 1, 1.2, 1.45, 1.75, 2.1, 2.6, 3.2];
type Side = "" | "contents" | "find" | "marks";
interface Pick { page: number; strips: Strip[]; text: string; x: number; y: number; under: boolean }

/** One sheet. It is drawn when it is near the screen and let go when it is far away. */
const Sheet = memo(function Sheet({ doc, n, wide, ratio, marks, lit, q, root, onMark }: { doc: Doc; n: number; wide: number; ratio: number; marks: Mark[]; lit: string; q: string; root: HTMLElement | null; onMark: (m: Mark) => void }) {
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), words = useRef<HTMLDivElement>(null), [near, setNear] = useState(false), [own, setOwn] = useState(0), [drawn, setDrawn] = useState(0), [bad, setBad] = useState(false);
  useEffect(() => { const el = box.current; if (!el) return; const io = new IntersectionObserver(([e]) => setNear(e.isIntersecting), { root, rootMargin: "120% 0px" }); io.observe(el); return () => io.disconnect(); }, [root]);
  useEffect(() => {
    const c = canvas.current, w = words.current; if (!near || !c || !w) return;
    const stop = new AbortController(); setBad(false);
    void (async () => {
      const p = await doc.getPage(n), v = p.getViewport({ scale: 1 }); if (stop.signal.aborted) return;
      setOwn(v.height / v.width); await draw(p, wide / v.width, c, w, stop.signal); if (!stop.signal.aborted) setDrawn((d) => d + 1);
    })().catch(() => { if (!stop.signal.aborted) setBad(true); });
    return () => { stop.abort(); c.width = c.height = 0; w.replaceChildren(); };
  }, [near, doc, n, wide]);
  // What was looked for, shown where it stands.
  const [hits, setHits] = useState<Strip[]>([]);
  useEffect(() => {
    const w = words.current, el = box.current, want = q.trim().toLowerCase().replace(/\s+/g, " "); if (!drawn || !w || !el || want.length < 2) return setHits([]);
    // The page as one run of letters, each knowing where it came from, so words broken over two lines are found too.
    const walk = document.createTreeWalker(w, NodeFilter.SHOW_TEXT), at: [Node, number][] = []; let text = "", was: Node | null = null;
    for (let t = walk.nextNode(); t; t = walk.nextNode()) { const s = t.nodeValue ?? ""; if (was && !/\s$/.test(text) && !/^\s/.test(s)) { text += " "; at.push([was, was.nodeValue!.length]); } for (let i = 0; i < s.length; i++) { if (/\s/.test(s[i]) && /\s$/.test(text)) continue; const c = s[i].toLowerCase(); text += /\s/.test(c) ? " " : c.length === 1 ? c : s[i]; at.push([t, i]); } was = t; }
    const page = el.getBoundingClientRect(), out: Strip[] = [], r = document.createRange();
    for (let i = text.indexOf(want); i >= 0 && out.length < 300; i = text.indexOf(want, i + want.length)) { const [a, x] = at[i], [b, y] = at[i + want.length - 1]; r.setStart(a, x); r.setEnd(b, Math.min(y + 1, b.nodeValue!.length)); out.push(...strips([...r.getClientRects()], page)); }
    setHits(out);
  }, [q, drawn]);
  return (
    <div className="rd-sheet" ref={box} data-page={n} style={{ width: wide, height: Math.round(wide * (own || ratio)) }} role="region" aria-label={`Page ${n}`} onClick={(e) => { if (!getSelection()?.isCollapsed) return; const r = e.currentTarget.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height, m = marks.find((k) => k.strips.some((s) => x >= s[0] && x <= s[0] + s[2] && y >= s[1] && y <= s[1] + s[3])); if (m) onMark(m); }}>
      <canvas ref={canvas} aria-hidden /><div className="rd-words" ref={words} />
      {marks.map((m) => m.strips.map((s, i) => <button key={`${m.id}${i}`} className={`rd-mark${lit === m.id ? " lit" : ""}`} data-mark={m.id} tabIndex={i ? -1 : 0} aria-hidden={i > 0} aria-label={`Highlight: ${m.text.slice(0, 80)}`} onClick={() => onMark(m)} style={{ left: `${s[0] * 100}%`, top: `${s[1] * 100}%`, width: `${s[2] * 100}%`, height: `${s[3] * 100}%` }} />))}
      {hits.map((s, i) => <i key={i} className="rd-hit" style={{ left: `${s[0] * 100}%`, top: `${s[1] * 100}%`, width: `${s[2] * 100}%`, height: `${s[3] * 100}%` }} />)}
      {bad && <p className="rd-bad">This page could not be drawn.</p>}
    </div>
  );
});

export function BookView({ id }: { id: string }) {
  const params = useSearchParams(), router = useRouter();
  const [book, setBook] = useState<Book | null>(null), [marks, setMarks] = useState<Mark[]>([]), [doc, setDoc] = useState<Doc | null>(null), [bad, setBad] = useState(""), [share, setShare] = useState(0), [locked, setLocked] = useState<ArrayBuffer | null>(null), [pass, setPass] = useState("");
  const [room, setRoom] = useState(0), [zoom, setZoom] = useState(3), [ratio, setRatio] = useState(1.414), [page, setPage] = useState(1), [typed, setTyped] = useState<string | null>(null), [night, setNight] = useState(false);
  const [side, setSide] = useState<Side>(""), [list, setList] = useState<Line[] | null>(null), [q, setQ] = useState(""), [hits, setHits] = useState<Hit[] | null>(null), [read, setRead] = useState(0), [pick, setPick] = useState<Pick | null>(null), [make, setMake] = useState<{ as: "note" | "card"; page: number; text: string; mark?: string } | null>(null), [lit, setLit] = useState("");
  const [root, setRoot] = useState<HTMLDivElement | null>(null), texts = useRef<string[]>([]), began = useRef(false), bar = useRef<HTMLDivElement>(null);
  const wide = Math.round(Math.max(260, Math.min(room - 24, 900)) * ZOOMS[zoom]);

  useEffect(() => { try { setNight(localStorage.getItem(NIGHT) === "1"); } catch { /* private window */ } }, []);
  useEffect(() => {
    let off = false, opened: Doc | null = null;
    void (async () => {
      const j = await readJson(`/api/reader?id=${id}`).catch(() => null);
      if (off) return;
      if (j?.ok) { setBook(j.data.book); setMarks(j.data.marks); } else if (j?.error) return setBad(j.error);
      const bytes = await bytesOf(id, setShare); if (off) return;
      // The worker takes the bytes away with it, and a locked one is asked twice.
      try { opened = await openPdf(bytes.slice(0)); } catch (e) { if ((e as { locked?: boolean }).locked) { setLocked(bytes); return; } throw e; }
      if (off) { void opened.loadingTask.destroy(); return; }
      setDoc(opened);
    })().catch((e: Error) => { if (!off) setBad(e.message); });
    return () => { off = true; void opened?.loadingTask.destroy(); };
  }, [id]);
  const unlock = async () => { try { setDoc(await openPdf(locked!.slice(0), pass)); setLocked(null); setBad(""); } catch (e) { setBad((e as Error).message); } };
  useEffect(() => { if (doc) void doc.getPage(1).then((p) => { const v = p.getViewport({ scale: 1 }); setRatio(v.height / v.width); }).catch(() => undefined); }, [doc]);
  useEffect(() => { if (!root) return; const ro = new ResizeObserver(([e]) => setRoom(Math.round(e.contentRect.width))); ro.observe(root); return () => ro.disconnect(); }, [root]);

  const show = useCallback((n: number, down = 0) => { const el = root?.querySelector<HTMLElement>(`[data-page="${n}"]`); if (root && el) root.scrollTop = el.offsetTop - 12 + el.offsetHeight * down; }, [root]);
  const goMark = useCallback((m: Mark) => { show(m.page, Math.max(0, (m.strips[0]?.[1] ?? 0) - 0.12)); setLit(m.id); }, [show]);
  // Where the link says, or where it was left.
  useEffect(() => {
    if (!doc || !root || !room || began.current) return; began.current = true;
    const h = marks.find((m) => m.id === params.get("h")), p = Number(params.get("p")); let left = 0; try { left = Number(localStorage.getItem(LEFT(id))); } catch { /* private window */ }
    requestAnimationFrame(() => { if (h) goMark(h); else show(Math.min(doc.numPages, p || left || book?.page || 1)); });
  }, [doc, root, room, marks, params, id, book, show, goMark]);
  useEffect(() => { const h = params.get("h"), m = began.current && h ? marks.find((x) => x.id === h) : null; if (m) goMark(m); }, [params]); // eslint-disable-line react-hooks/exhaustive-deps -- only when the address changes

  // Which page is being read, kept a moment after it settles.
  useEffect(() => {
    if (!root) return; let t = 0;
    const f = () => { setPick(null); if (t) return; t = requestAnimationFrame(() => { t = 0; const mid = root.scrollTop + root.clientHeight / 3, all = root.querySelectorAll<HTMLElement>("[data-page]"); let lo = 0, hi = all.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (all[m].offsetTop <= mid) lo = m; else hi = m - 1; } setPage(lo + 1); }); };
    root.addEventListener("scroll", f, { passive: true }); return () => { root.removeEventListener("scroll", f); cancelAnimationFrame(t); };
  }, [root, doc]);
  useEffect(() => { if (!doc || !began.current) return; try { localStorage.setItem(LEFT(id), String(page)); } catch { /* private window */ } const t = setTimeout(() => { if (navigator.onLine) void tell({ op: "page", id, page }); }, 2500); return () => clearTimeout(t); }, [doc, id, page]);

  // Words picked on a page.
  useEffect(() => {
    if (!root) return; let t: ReturnType<typeof setTimeout>;
    const look = () => { clearTimeout(t); t = setTimeout(() => {
      const s = getSelection(); if (!s || s.isCollapsed || !s.rangeCount || !root.contains(s.anchorNode)) { if (!bar.current?.contains(document.activeElement)) setPick(null); return; }
      const r = s.getRangeAt(0), sheet = (r.startContainer.parentElement ?? null)?.closest<HTMLElement>("[data-page]"), text = flow(s.toString()); if (!sheet || text.length < 2) return setPick(null);
      // A passage that runs over the edge is marked on the page it starts on.
      const size = sheet.getBoundingClientRect(), lines = strips([...r.getClientRects()].filter((b) => b.top < size.bottom && b.bottom > size.top), size); if (!lines.length) return setPick(null);
      const top = size.top + lines[0][1] * size.height, last = lines.at(-1)!, under = top < 130;
      setPick({ page: Number(sheet.dataset.page), strips: lines, text: text.slice(0, 6000), x: Math.max(150, Math.min(innerWidth - 150, size.left + (lines[0][0] + lines[0][2] / 2) * size.width)), y: under ? size.top + (last[1] + last[3]) * size.height + 10 : top - 10, under });
    }, 180); };
    document.addEventListener("selectionchange", look); return () => { clearTimeout(t); document.removeEventListener("selectionchange", look); };
  }, [root]);

  const mark = useCallback(async (p: Pick): Promise<string | undefined> => {
    const m: Mark = { id: crypto.randomUUID(), book: id, page: p.page, strips: p.strips, text: p.text, at: new Date().toISOString() };
    setMarks((a) => [...a, m].sort((x, y) => x.page - y.page || x.strips[0][1] - y.strips[0][1])); getSelection()?.removeAllRanges(); setPick(null);
    const r = await tell({ op: "mark", id, mark: m.id, page: m.page, text: m.text, strips: m.strips });
    if (r.ok) { notifyDataChanged("books"); return m.id; }
    setMarks((a) => a.filter((x) => x.id !== m.id)); toast("Not highlighted", r.error); return undefined;
  }, [id]);
  const unmark = async (m: Mark) => { setMarks((a) => a.filter((x) => x.id !== m.id)); setLit(""); const r = await tell({ op: "unmark", mark: m.id }); if (!r.ok) { setMarks((a) => [...a, m].sort((x, y) => x.page - y.page)); toast("Not removed", r.error); } else notifyDataChanged("books"); };
  const start = async (as: "note" | "card", p: Pick) => { setMake({ as, page: p.page, text: p.text }); const m = await mark(p); if (m) setMake((x) => x && { ...x, mark: m }); };
  const ask = (text: string, n: number) => { askSage({ quote: `${text.slice(0, 1700)}\n(${book?.title ?? "A PDF"}, page ${n})` }); setPick(null); getSelection()?.removeAllRanges(); };

  useEffect(() => { if (side === "contents" && doc && !list) void contents(doc).then(setList); }, [side, doc, list]);
  const seek = async () => {
    if (!doc || q.trim().length < 2) return setHits(null);
    for (let i = texts.current.length; i < doc.numPages; i++) { texts.current[i] = await doc.getPage(i + 1).then(textOf).catch(() => ""); if (i % 10 === 0) { setRead(i + 1); setHits(seekIn(texts.current, q)); } }
    setRead(0); setHits(seekIn(texts.current, q));
  };
  useEffect(() => { const f = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") { e.preventDefault(); setSide("find"); setTimeout(() => document.querySelector<HTMLInputElement>(".rd-find input")?.focus(), 30); } else if (e.key === "Escape") { setMake(null); setLit(""); } }; window.addEventListener("keydown", f); return () => window.removeEventListener("keydown", f); }, []);
  const byPage = useMemo(() => { const m = new Map<number, Mark[]>(); for (const x of marks) m.set(x.page, [...(m.get(x.page) ?? []), x]); return m; }, [marks]), NONE = useRef<Mark[]>([]).current, onMark = useCallback((m: Mark) => { setLit(m.id); setSide("marks"); }, []);
  const near = useRef(page); near.current = page;
  const size = (by: number) => setZoom((z) => Math.max(0, Math.min(ZOOMS.length - 1, z + by)));
  // Wider or narrower, it is still the same page.
  useLayoutEffect(() => { if (began.current) show(near.current); }, [wide, show]);
  const blank = doc && hits && !hits.length && !read && texts.current.length > 0 && texts.current.every((t) => !t.trim());

  return (
    <div className={`rd${side ? " by" : ""}${night ? " night" : ""}`}>
      <header className="rd-bar">
        <button className="act icon" onClick={() => router.push("/reader")} aria-label="All books" title="All books"><ArrowLeft aria-hidden /></button>
        <h1 className="rd-name" title={book?.title}>{book?.title ?? "Reader"}</h1>
        {doc && <>
          <form onSubmit={(e) => { e.preventDefault(); const n = Number(typed); if (n >= 1) show(Math.min(doc.numPages, Math.round(n))); setTyped(null); (e.currentTarget.elements[0] as HTMLElement).blur(); }}><input inputMode="numeric" value={typed ?? page} onChange={(e) => setTyped(e.target.value.replace(/\D/g, ""))} onBlur={() => setTyped(null)} aria-label="Go to page" /><span>of {doc.numPages}</span></form>
          <span className="rd-zoom"><button className="act icon" onClick={() => size(-1)} disabled={!zoom} aria-label="Smaller"><Minus aria-hidden /></button><button className="act icon" onClick={() => size(1)} disabled={zoom === ZOOMS.length - 1} aria-label="Larger"><Plus aria-hidden /></button></span>
          <button className="act icon rd-moon" aria-pressed={night} onClick={() => { setNight(!night); try { localStorage.setItem(NIGHT, night ? "0" : "1"); } catch { /* private window */ } }} aria-label="Dark pages" title="Dark pages"><Moon aria-hidden /></button>
          {([["contents", "Contents", List], ["find", "Find", Search], ["marks", "Highlights", Highlighter]] as const).map(([k, l, I]) => <button key={k} className={`act icon${side === k ? " on" : ""}`} aria-pressed={side === k} onClick={() => setSide(side === k ? "" : k)} aria-label={l} title={l}><I aria-hidden /></button>)}
        </>}
      </header>

      <div className="rd-doc" ref={setRoot} tabIndex={0} aria-label="Pages">
        {bad && !locked && <div className="rd-wait"><p className="k-err" role="alert">{bad}</p><p><button className="act" onClick={() => location.reload()}>Try again</button> <Link className="act" href="/reader">All books</Link></p></div>}
        {locked && <form className="rd-wait" onSubmit={(e) => { e.preventDefault(); void unlock(); }}><p role="status">{bad || "This PDF is locked. What is its password?"}</p><input className="fld" type="password" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Password of the PDF" autoComplete="off" autoFocus /><button className="act go">Open it</button><p className="k-note">It is used here to open the file, and not kept.</p></form>}
        {!doc && !bad && !locked && <div className="rd-wait" role="status"><p>{share > 0 && share < 1 ? `Getting it, ${Math.round(share * 100)}%` : "Opening it"}</p></div>}
        {doc && room > 0 && Array.from({ length: doc.numPages }, (_, i) => <Sheet key={i} doc={doc} n={i + 1} wide={wide} ratio={ratio} root={root} marks={byPage.get(i + 1) ?? NONE} lit={lit} q={side === "find" ? q : ""} onMark={onMark} />)}
      </div>

      {side && <aside className="rd-side" aria-label={side === "contents" ? "Contents" : side === "find" ? "Find" : "Highlights"}>
        <header><h2>{side === "contents" ? "Contents" : side === "find" ? "Find" : `Highlights${marks.length ? ` (${marks.length})` : ""}`}</h2><button className="act icon" onClick={() => setSide("")} aria-label="Close"><X aria-hidden /></button></header>
        {side === "contents" && (!list ? <p className="k-note">Reading them</p> : list.length ? <ul className="rd-toc">{list.map((l, i) => <li key={i} style={{ paddingLeft: l.depth * 14 }}><button onClick={() => void pageOf(doc!, l.dest).then((n) => n && show(n))}>{l.title}</button></li>)}</ul> : <p className="k-note">This PDF came without a list of contents.</p>)}
        {side === "find" && <>
          <form className="rd-find" onSubmit={(e) => { e.preventDefault(); void seek(); }}><input className="fld" value={q} onChange={(e) => { setQ(e.target.value); setHits(null); }} placeholder="Words in this book" aria-label="Words in this book" /><button className="act" disabled={read > 0}>Find</button></form>
          <p className="k-note" role="status">{read ? `Reading page ${read} of ${doc!.numPages}` : blank ? "This PDF is pictures of pages, so it has no words to find. Scan it in the Scanner to give it some." : hits ? (hits.length ? `${hits.length}${hits.length === 200 ? " or more" : ""} found` : "Nothing found.") : ""}</p>
          {hits && <ul className="rd-hits">{hits.map((h, i) => <li key={i}><button onClick={() => show(h.page)}><small>Page {h.page}</small>{h.said}</button></li>)}</ul>}
        </>}
        {side === "marks" && (marks.length ? <ul className="rd-hits">{marks.map((m) => <li key={m.id} className={lit === m.id ? "on" : ""} ref={lit === m.id ? (el) => { el?.scrollIntoView({ block: "nearest" }); } : undefined}><button onClick={() => goMark(m)}><small>Page {m.page}</small>{m.text.length > 260 ? `${m.text.slice(0, 260)}…` : m.text}</button><div><button className="act" onClick={() => setMake({ as: "note", page: m.page, text: m.text, mark: m.id })}><NotebookPen aria-hidden /> Note</button><button className="act" onClick={() => setMake({ as: "card", page: m.page, text: m.text, mark: m.id })}><WalletCards aria-hidden /> Card</button><button className="act icon" onClick={() => void unmark(m)} aria-label="Remove this highlight" title="Remove"><Trash2 aria-hidden /></button></div></li>)}</ul> : <p className="k-note">None yet. Pick some words on a page to highlight them.</p>)}
      </aside>}

      {pick && !make && <div className={`rd-pick${pick.under ? " under" : ""}`} ref={bar} style={{ left: pick.x, top: pick.y }} role="toolbar" aria-label="About the words you picked" onPointerDown={(e) => e.preventDefault()}>
        <button onClick={() => void mark(pick)}><Highlighter aria-hidden /> Highlight</button><button onClick={() => void start("note", pick)}><NotebookPen aria-hidden /> Note</button><button onClick={() => void start("card", pick)}><WalletCards aria-hidden /> Card</button><button onClick={() => ask(pick.text, pick.page)}><MessageSquareQuote aria-hidden /> Ask</button>
      </div>}
      {make && <Make key={`${make.as}${make.text}`} id={id} m={make} onClose={() => setMake(null)} />}
    </div>
  );
}

/** A passage on its way to being a note or a card. */
function Make({ id, m, onClose }: { id: string; m: { as: "note" | "card"; page: number; text: string; mark?: string }; onClose: () => void }) {
  const [own, setOwn] = useState(""), [front, setFront] = useState(""), [back, setBack] = useState(m.text), [busy, setBusy] = useState<"" | "save" | "write">(""), [bad, setBad] = useState("");
  const save = async () => {
    setBusy("save"); setBad("");
    const r = await tell<{ id: string; title: string } | null>(m.as === "note" ? { op: "note", id, page: m.page, text: m.text, own, mark: m.mark } : { op: "card", id, page: m.page, front, back, mark: m.mark });
    setBusy(""); if (!r.ok) return setBad(r.error ?? "It was not saved.");
    notifyDataChanged(m.as === "note" ? "notes" : "review"); toast(m.as === "note" ? "In your notes" : "Card made", m.as === "note" ? `"${r.data!.title}", in Reading.` : `It is due now, in Review. Its page is ${m.page}.`); onClose();
  };
  const write = async () => { setBusy("write"); setBad(""); const r = await tell<{ front: string; back: string }>({ op: "question", text: m.text }); setBusy(""); if (r.ok) { setFront(r.data!.front); setBack(r.data!.back); } else setBad(r.error ?? "Nothing answered."); };
  return (
    <form className="rd-make" role="dialog" aria-label={m.as === "note" ? "Into your notes" : "A study card"} onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <header><h2>{m.as === "note" ? "Into your notes" : "A study card"}</h2><button type="button" className="act icon" onClick={onClose} aria-label="Close"><X aria-hidden /></button></header>
      {m.as === "note" ? <><blockquote>{m.text}</blockquote><label>What you make of it<textarea className="fld" rows={3} value={own} onChange={(e) => setOwn(e.target.value)} autoFocus maxLength={4000} /></label></>
        : <><label>Question<textarea className="fld" rows={2} value={front} onChange={(e) => setFront(e.target.value)} autoFocus maxLength={2000} required /></label><label>Answer<textarea className="fld" rows={4} value={back} onChange={(e) => setBack(e.target.value)} maxLength={6000} required /></label></>}
      {bad && <p className="k-err" role="alert">{bad}</p>}
      <footer><button className="act go" disabled={!!busy || (m.as === "card" && (!front.trim() || !back.trim()))}>{busy === "save" ? "Saving" : m.as === "note" ? "Save to notes" : "Make the card"}</button>{m.as === "card" && <button type="button" className="act" disabled={!!busy} onClick={() => void write()} title={placeOf(id, m.page)}><Sparkles aria-hidden /> {busy === "write" ? "Writing it" : "Write the question for me"}</button>}</footer>
    </form>
  );
}
