"use client";

import { useRouter } from "next/navigation";
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { EditorContent, useEditor, type Editor, type JSONContent } from "@tiptap/react";
import { Brackets, Code2, Heading, List, ListChecks, ListOrdered, Minus, Quote, Redo2, Sigma, Undo2, Workflow } from "lucide-react";
import { key } from "@/core/brain";
import { again, parts } from "./marks";
import type { Doc } from "@/core/brain/md";
import { canon } from "@/core/offline/merge";
import { saveNote } from "@/lib/offline-store";
import { going, type Note } from "./note";
import "./brain.css";

type Cmd = { id: string; name: string; icon: typeof List; run: (e: Editor) => void };
const CMDS: Cmd[] = [
  { id: "heading", name: "Heading", icon: Heading, run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "todo", name: "To-do", icon: ListChecks, run: (e) => e.chain().focus().toggleTaskList().run() },
  { id: "list", name: "List", icon: List, run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "numbers", name: "Numbers", icon: ListOrdered, run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "quote", name: "Quote", icon: Quote, run: (e) => e.chain().focus().toggleBlockquote().run() },
  { id: "code", name: "Code", icon: Code2, run: (e) => e.chain().focus().toggleCodeBlock().run() },
  { id: "diagram", name: "Diagram", icon: Workflow, run: (e) => e.chain().focus().insertContent({ type: "codeBlock", attrs: { language: "mermaid" }, content: [{ type: "text", text: "flowchart LR\n  A[Start] --> B{Is it clear?}\n  B -->|Yes| C[Do it]\n  B -->|No| D[Ask]" }] }).run() },
  { id: "maths", name: "Maths", icon: Sigma, run: (e) => { e.chain().focus().insertContent("$$x^2$$").setTextSelection(e.state.selection.from + 2).run(); e.commands.setTextSelection({ from: e.state.selection.from, to: e.state.selection.from + 3 }); } },
  { id: "line", name: "Line", icon: Minus, run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: "link", name: "Link a note", icon: Brackets, run: (e) => e.chain().focus().insertContent("[[").run() },
];

interface Ask { kind: "link" | "tag" | "cmd"; q: string; from: number; to: number; x: number; y: number }
type Pick = { id: string; name: string; say?: string; icon?: typeof List; go: (e: Editor, a: Ask) => void };
export interface EditorHandle { flush: () => Promise<boolean> }

/** One note, saved as it is written. `[[` joins it to another, `#` tags it, `/` puts a part in. */
export const NoteEditor = forwardRef<EditorHandle, {
  note: Note; names: string[]; tags: string[]; auto?: boolean;
  onLink: (title: string) => void; onTag?: (tag: string) => void; onChange?: (content: JSONContent) => void; onState?: (s: string) => void;
}>(function NoteEditor({ note, names, tags, auto, onLink, onTag, onChange, onState }, ref) {
  const [ask, setAsk] = useState<Ask | null>(null), [at, setAt] = useState(0), [state, setState] = useState("");
  const box = useRef<HTMLDivElement>(null), timer = useRef<ReturnType<typeof setTimeout> | null>(null), waiting = useRef<JSONContent | null>(null);
  const router = useRouter(), known = useRef(new Set<string>()), live = useRef({ onLink, onTag, onChange, onState, go: router.push });
  live.current = { onLink, onTag, onChange, onState, go: router.push };
  const say = useCallback((s: string) => { setState(s); live.current.onState?.(s); }, []);

  // The note as this editor and the server last agreed on it.
  const agreed = useRef<JSONContent>(note.content), ed = useRef<Editor | null>(null);
  /** Somebody else had changed it too. What was put together goes in, unless more has been typed since. */
  const take = useCallback((sent: unknown, now: unknown) => {
    const e = ed.current;
    agreed.current = sent as JSONContent;
    if (!e || e.isDestroyed || waiting.current || canon(now) === canon(sent) || canon(e.getJSON()) !== canon(sent)) return;
    const { from, to } = e.state.selection, most = () => e.state.doc.content.size;
    e.commands.setContent(now as JSONContent, { emitUpdate: false });
    agreed.current = e.getJSON(); live.current.onChange?.(agreed.current);
    if (e.isFocused) e.commands.setTextSelection({ from: Math.min(from, most()), to: Math.min(to, most()) });
  }, []);
  useEffect(() => { const f = (e: Event) => { const d = (e as CustomEvent<{ id: string; sent: unknown; content: unknown }>).detail; if (d.id === note.id) take(d.sent, d.content); }; window.addEventListener("sage:note", f); return () => window.removeEventListener("sage:note", f); }, [note.id, take]);

  const flush = useCallback(async (leaving = false) => {
    if (timer.current) { clearTimeout(timer.current); timer.current = null; }
    const content = waiting.current;
    if (!content) { await going.get(note.id); return true; }
    waiting.current = null;
    // One at a time, in order, each from where the last one left it.
    let kept = false;
    const send = async () => { const r = await saveNote(note.id, content as Doc, agreed.current as Doc, leaving); kept = !!r.waiting; if (r.ok && !r.waiting) take(content, r.content ?? content); return r.ok; };
    const before = going.get(note.id), mine = before ? before.then(send) : send();
    going.set(note.id, mine);
    const ok = await mine;
    if (going.get(note.id) === mine) going.delete(note.id);
    if (!ok) waiting.current ??= content;
    say(!ok ? "Not saved" : kept ? "Saved on this device" : "Saved");
    return ok;
  }, [note.id, say, take]);
  useImperativeHandle(ref, () => ({ flush: () => flush() }), [flush]);

  const look = (e: Editor) => {
    const { selection: s } = e.state, $f = s.$from;
    if (!s.empty || !e.isFocused || $f.parent.type.name === "codeBlock") return setAsk(null);
    const before = $f.parent.textBetween(0, $f.parentOffset, undefined, "\ufffc");
    const m = /\[\[([^[\]\n|#]{0,60})$/.exec(before), t = m ? null : /(?:^|\s)#([\p{L}\d_/-]{0,40})$/u.exec(before), c = m || t ? null : /^\/([a-z-]{0,20})$/i.exec(before), hit = m ?? t ?? c;
    if (!hit || !box.current) return setAsk(null);
    const from = s.from - hit[1].length, p = e.view.coordsAtPos(from), r = box.current.getBoundingClientRect(), z = r.width / (box.current.offsetWidth || r.width);
    setAsk({ kind: m ? "link" : t ? "tag" : "cmd", q: hit[1], from, to: s.from, x: Math.max(0, Math.min((p.left - r.left) / z, box.current.offsetWidth - 290)), y: (p.bottom - r.top) / z + 6 });
  };
  const keys = useRef<(e: KeyboardEvent) => boolean>(() => false);
  const editor = useEditor({
    extensions: parts((t) => known.current.has(key(t)), "Write. Type [[ to join a note, # to tag, / for a list or a heading"),
    content: note.content?.type === "doc" ? note.content : { type: "doc", content: [] },
    immediatelyRender: false, autofocus: auto ? "end" : false,
    editorProps: {
      attributes: { class: "bn-doc", "aria-label": note.title || "Note", role: "textbox", "aria-multiline": "true" },
      handleKeyDown: (_, e) => keys.current(e),
      handleClick: (_v, _p, e) => {
        // A link to a place in here, such as a page of a book, opens in here.
        const a = (e.target as HTMLElement).closest<HTMLAnchorElement>("a[href^='/']");
        if (a && !a.getAttribute("href")!.startsWith("//") && !e.metaKey && !e.ctrlKey) { e.preventDefault(); e.stopPropagation(); live.current.go(a.getAttribute("href")!); return true; }
        const el = (e.target as HTMLElement).closest<HTMLElement>("[data-to], [data-tag]");
        if (!el || e.shiftKey) return false;
        if (el.dataset.to) live.current.onLink(el.dataset.to); else live.current.onTag?.(el.dataset.tag!);
        return true;
      },
    },
    onUpdate: ({ editor: e }) => {
      waiting.current = e.getJSON(); live.current.onChange?.(waiting.current); say("Saving"); look(e);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), 700);
    },
    onSelectionUpdate: ({ editor: e }) => look(e), onBlur: () => setTimeout(() => setAsk(null), 160),
  });

  ed.current = editor;
  useEffect(() => { known.current = new Set(names.map(key)); if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(again, true)); }, [names, editor]);
  useEffect(() => {
    const go = () => void flush(true);
    window.addEventListener("pagehide", go);
    return () => { window.removeEventListener("pagehide", go); void flush(); };
  }, [flush]);

  const q = ask ? key(ask.q) : "", near = (list: string[]) => list.filter((n) => key(n).includes(q)).sort((a, b) => Number(key(b).startsWith(q)) - Number(key(a).startsWith(q))).slice(0, 7);
  const put = (title: string): Pick["go"] => (e, a) => { const after = e.state.doc.textBetween(a.to, Math.min(a.to + 2, e.state.doc.content.size), "\n"); e.chain().focus().insertContentAt({ from: a.from - 2, to: a.to + (after === "]]" ? 2 : 0) }, `[[${title}]] `).run(); };
  const picks: Pick[] = !ask ? [] : ask.kind === "link"
    ? [...near(names.filter((n) => key(n) !== key(note.title))).map((n) => ({ id: n, name: n, go: put(n) })), ...(q && !names.some((n) => key(n) === q) ? [{ id: "+", name: ask.q.trim(), say: "a new note", go: put(ask.q.trim()) }] : [])]
    : ask.kind === "tag" ? near(tags.filter((t) => t !== q)).map((t) => ({ id: t, name: `#${t}`, go: (e, a) => void e.chain().focus().insertContentAt({ from: a.from, to: a.to }, `${t} `).run() }))
    : CMDS.filter((c) => `${c.id} ${c.name}`.toLowerCase().includes(q)).map((c) => ({ id: c.id, name: c.name, icon: c.icon, go: (e, a) => { e.chain().focus().deleteRange({ from: a.from - 1, to: a.to }).run(); c.run(e); } }));
  const on = Math.min(at, picks.length - 1);
  useEffect(() => setAt(0), [ask?.q, ask?.kind]);
  keys.current = (e) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && editor) {
      const el = editor.view.domAtPos(editor.state.selection.from).node.parentElement?.closest<HTMLElement>("[data-to]");
      if (el) { onLink(el.dataset.to!); return true; }
    }
    if (!ask || !picks.length || !editor) return false;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { setAt((on + (e.key === "ArrowDown" ? 1 : picks.length - 1)) % picks.length); return true; }
    if (e.key === "Enter" || e.key === "Tab") { picks[on].go(editor, ask); setAsk(null); return true; }
    if (e.key === "Escape") { setAsk(null); e.stopPropagation(); return true; }
    return false;
  };

  return (
    <div className="bn-ed" ref={box}>
      <div className="bn-bar" role="toolbar" aria-label="Parts of a note">
        {CMDS.map((c) => <button key={c.id} type="button" title={c.name} aria-label={c.name} disabled={!editor} onMouseDown={(e) => e.preventDefault()} onClick={() => editor && c.run(editor)}><c.icon aria-hidden /></button>)}
        <button type="button" title="Undo" aria-label="Undo" onClick={() => editor?.chain().focus().undo().run()}><Undo2 aria-hidden /></button>
        <button type="button" title="Redo" aria-label="Redo" onClick={() => editor?.chain().focus().redo().run()}><Redo2 aria-hidden /></button>
        <span role="status" className={state === "Not saved" ? "dn" : ""}>{state}</span>
        {state === "Not saved" && <button type="button" className="act" onClick={() => void flush()}>Try again</button>}
      </div>
      <EditorContent editor={editor} />
      {ask && picks.length > 0 && (
        <ul className="bn-pop" style={{ left: ask.x, top: ask.y }} role="listbox" aria-label={ask.kind === "link" ? "Join to" : ask.kind === "tag" ? "Tags" : "Put in"}>
          {picks.map((p, i) => <li key={p.id} role="option" aria-selected={i === on} onMouseDown={(e) => { e.preventDefault(); if (editor) p.go(editor, ask); setAsk(null); }} onMouseEnter={() => setAt(i)}>{p.icon && <p.icon aria-hidden />}<span>{p.name}</span>{p.say && <small>{p.say}</small>}</li>)}
        </ul>
      )}
    </div>
  );
});
