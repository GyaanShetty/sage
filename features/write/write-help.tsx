"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowUp, Sparkles, Undo2 } from "lucide-react";
import { WAYS_TO_WRITE, type WriteHow } from "@/core/fill/write";
import { sound } from "@/lib/sound";
import "./write.css";

type Box = HTMLTextAreaElement | HTMLElement;
const isArea = (el: Element | null): el is HTMLTextAreaElement => el instanceof HTMLTextAreaElement;
/** Code, a whiteboard and anything that is already talking to the model have no use for this. */
const SKIP = "[data-nowrite], .ak, .cl-editor, .cl-stdin, .bd, .core-box, .chat, dialog.core";

/** The box being written in, if it is one with room for sentences. */
function boxOf(t: EventTarget | null): Box | null {
  const el = t as Element | null, hit = isArea(el) ? el : el?.closest?.<HTMLElement>(".ProseMirror");
  if (!hit || hit.closest(SKIP) || (isArea(hit) && (hit.readOnly || hit.disabled || hit.spellcheck === false))) return null;
  return hit;
}

/** What it would work on: the words picked out, or else all of it. In a note, the paragraph you are in. */
function piece(el: Box): { text: string; from: number; to: number } {
  if (isArea(el)) { const a = el.selectionStart, b = el.selectionEnd; return b - a > 2 ? { text: el.value.slice(a, b), from: a, to: b } : { text: el.value, from: 0, to: el.value.length }; }
  const s = getSelection();
  return { text: s && !s.isCollapsed && el.contains(s.anchorNode) ? s.toString() : paragraph(el)?.textContent ?? "", from: 0, to: 0 };
}
function paragraph(el: HTMLElement): HTMLElement | null {
  let n: Node | null = getSelection()?.anchorNode ?? null;
  if (!n || !el.contains(n) || n === el) return el.firstElementChild as HTMLElement | null;
  while (n.parentNode && n.parentNode !== el) n = n.parentNode;
  return n as HTMLElement;
}
/** Set it the way typing would, so whatever is listening hears it. */
function put(el: HTMLTextAreaElement, value: string, from: number, to: number) {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(el, value);
  el.dispatchEvent(new Event("input", { bubbles: true })); el.focus(); el.setSelectionRange(from, to);
}

const labelOf = (el: Box) => el.getAttribute("aria-label") || (isArea(el) ? el.labels?.[0]?.textContent?.trim() || el.placeholder : "") || "a note";

/**
 * Help with the words, in any box on any page.
 *
 * A small mark in the corner of whatever is being written in. It works on what
 * is picked out or on all of it, puts the answer straight into the box, and
 * one press puts back what was there.
 */
export function WriteHelp() {
  const [el, setEl] = useState<Box | null>(null), [at, setAt] = useState<{ x: number; y: number; up: boolean } | null>(null), [open, setOpen] = useState(false), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [own, setOwn] = useState(""), [was, setWas] = useState<{ el: HTMLTextAreaElement; value: string } | null>(null);
  const me = useRef<HTMLDivElement>(null), held = useRef(el); held.current = el;

  useEffect(() => {
    const come = (e: FocusEvent) => { if (me.current?.contains(e.target as Node)) return; const b = boxOf(e.target); if (b !== held.current) { setOpen(false); setErr(""); setWas(null); } setEl(b); };
    const press = (e: PointerEvent) => { if (!me.current?.contains(e.target as Node) && !held.current?.contains(e.target as Node)) { setOpen(false); if (!boxOf(e.target)) setEl(null); } };
    document.addEventListener("focusin", come); document.addEventListener("pointerdown", press, true);
    return () => { document.removeEventListener("focusin", come); document.removeEventListener("pointerdown", press, true); };
  }, []);

  // It sits in the corner of the box, wherever the page puts that.
  const place = useCallback(() => {
    const b = held.current;
    if (!b?.isConnected) { setEl(null); return; }
    const r = b.getBoundingClientRect(), y = Math.min(r.bottom, innerHeight - 8);
    setAt(r.width < 120 || r.bottom < 60 || r.top > innerHeight - 30 ? null : { x: r.right - 8, y: y - 8, up: y > innerHeight * 0.55 });
  }, []);
  useLayoutEffect(() => {
    if (!el) { setAt(null); return; }
    place();
    const ro = new ResizeObserver(place); ro.observe(el);
    document.addEventListener("scroll", place, true); window.addEventListener("resize", place);
    return () => { ro.disconnect(); document.removeEventListener("scroll", place, true); window.removeEventListener("resize", place); };
  }, [el, place]);

  const run = async (how: WriteHow | null) => {
    if (!el || busy) return;
    const p = piece(el), ask = own.trim();
    if (how && !p.text.trim()) { setErr("Write a little first, or say what it should write."); return; }
    setBusy(true); setErr("");
    const range = isArea(el) ? null : getSelection()?.rangeCount ? getSelection()!.getRangeAt(0).cloneRange() : null;
    const j = await fetch("/api/write", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: p.text, ...(how ? { how } : { ask }), about: labelOf(el) }) }).then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!j?.ok) { setErr(j?.error ?? "That didn't get through."); return; }
    const out = String(j.data.text);
    if (isArea(el)) {
      const v = el.value;
      // Typed in while it was thinking: what was sent is not what is there, so it isn't written over.
      if (v.slice(p.from, p.to) !== p.text) { setErr("You changed it while it was thinking, so nothing was replaced."); return; }
      const next = how === "more" ? `${p.text.replace(/\s+$/, "")} ${out}` : out;
      setWas({ el, value: v }); put(el, v.slice(0, p.from) + next + v.slice(p.to), p.from, p.from + next.length);
    } else {
      el.focus(); const s = getSelection();
      if (range && s) { s.removeAllRanges(); s.addRange(range); }
      const para = paragraph(el);
      if (s && para && (s.isCollapsed || how === "more")) { const r = document.createRange(); r.selectNodeContents(para); if (how === "more") r.collapse(false); s.removeAllRanges(); s.addRange(r); }
      // Through the editor's own hands, so its own undo takes it back.
      document.execCommand("insertText", false, how === "more" ? ` ${out}` : out);
    }
    setOwn(""); setOpen(false); sound.chime();
  };

  if (!el || !at) return null;
  return createPortal(
    <div ref={me} className="wh" style={{ left: at.x, top: at.y }} onKeyDown={(e) => { if (e.key === "Escape" && open) { e.stopPropagation(); setOpen(false); el.focus(); } }}>
      {was?.el === el && !open && <button className="wh-b" onClick={() => { put(was.el, was.value, was.value.length, was.value.length); setWas(null); }}><Undo2 aria-hidden /> Put it back</button>}
      {/* Pressing it must not take the cursor out of the box: that is what it works on. */}
      <button className="wh-b on" onPointerDown={(e) => e.preventDefault()} onClick={() => { setOpen(!open); setErr(""); sound.tick(); }} aria-expanded={open} aria-label="Help with the writing" title="Help with the writing">{busy ? <i className="spin-b" /> : <Sparkles aria-hidden />}</button>
      {open && (
        <div className={`wh-m${at.up ? " up" : ""}`} role="group" aria-label="Help with the writing">
          <form onSubmit={(e) => { e.preventDefault(); if (own.trim()) void run(null); }}><input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Say what to do with it" aria-label="Say what to do with it" maxLength={400} /><button disabled={!own.trim() || busy} aria-label="Do it"><ArrowUp aria-hidden /></button></form>
          {err ? <p role="alert">{err}</p> : busy ? <p role="status">Writing</p> : null}
          <ul>{(Object.keys(WAYS_TO_WRITE) as WriteHow[]).map((k) => <li key={k}><button disabled={busy} onPointerDown={(e) => e.preventDefault()} onClick={() => void run(k)}>{WAYS_TO_WRITE[k].name}</button></li>)}</ul>
        </div>
      )}
    </div>, (el.closest("dialog") ?? document.body) as Element);
}
