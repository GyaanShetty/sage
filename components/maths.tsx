"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { pieces } from "@/core/maths";
import "./maths.css";

type Katex = (typeof import("katex"))["default"];
let lib: Katex | null = null, coming: Promise<Katex> | null = null;
/** The setting code and its letters come the first time there is something to set. */
const load = () => (coming ??= Promise.all([import("katex"), import("katex/dist/katex.min.css")]).then(([k]) => (lib = k.default)).catch((e: unknown) => { coming = null; throw e; }));
const made = new Map<string, string>();
function set(k: Katex, tex: string, block: boolean): string {
  const at = `${block}${tex}`, had = made.get(at);
  if (had !== undefined) return had;
  let html = "";
  // Nothing in it may make a link or load a file, and a mistake is shown as it was typed.
  try { html = k.renderToString(tex, { displayMode: block, throwOnError: true, trust: false, strict: false, maxSize: 20, maxExpand: 300 }); } catch { /* not maths, or not finished */ }
  if (made.size > 400) made.clear();
  made.set(at, html);
  return html;
}

export function Sum({ tex, block = false }: { tex: string; block?: boolean }) {
  const [k, setK] = useState<Katex | null>(lib);
  useEffect(() => { if (k) return; let on = true; load().then((x) => { if (on) setK(() => x); }, () => undefined); return () => { on = false; }; }, [k]);
  const html = k ? set(k, tex, block) : "";
  return html ? <span className={`mx${block ? " mx-b" : ""}`} dangerouslySetInnerHTML={{ __html: html }} /> : <span className={`mx-raw${block ? " mx-b" : ""}`}>{tex}</span>;
}

/** Words with their maths set. `words` draws the rest, where it is more than plain text. */
export function Maths({ text, words }: { text: string; words?: (s: string) => ReactNode }) {
  const all = pieces(text);
  return <>{all.map((p) => <Fragment key={p.at}>{p.tex === undefined ? (words ? words(p.text) : p.text) : <Sum tex={p.tex} block={p.block} />}</Fragment>)}</>;
}

/** The same, for the editor, which draws outside React. */
export function setInto(el: HTMLElement, tex: string, block: boolean): void {
  el.className = `mx${block ? " mx-b" : ""}`;
  const go = (k: Katex) => { const html = set(k, tex, block); if (html) el.innerHTML = html; else { el.className += " mx-raw"; el.textContent = tex; } };
  if (lib) go(lib); else { el.textContent = tex; load().then(go, () => undefined); }
}
