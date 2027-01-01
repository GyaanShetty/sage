"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Download, Maximize2, X } from "lucide-react";
import "./diagram.css";

type Mermaid = (typeof import("mermaid"))["default"];
let ready: Promise<Mermaid> | null = null, count = 0;
/** The drawing code is large, so it is only fetched when there is something to draw. */
const load = () => (ready ??= import("mermaid").then(({ default: m }) => {
  m.initialize({
    startOnLoad: false, securityLevel: "strict", suppressErrorRendering: true, theme: "base", fontFamily: "inherit", maxTextSize: 20_000, maxEdges: 300,
    themeVariables: {
      darkMode: true, background: "#141414", fontSize: "14px", primaryColor: "#232323", primaryTextColor: "#f2f2f2", primaryBorderColor: "#6a6a6a", secondaryColor: "#1b1b1b", secondaryTextColor: "#f2f2f2", secondaryBorderColor: "#555555", tertiaryColor: "#191919", tertiaryTextColor: "#f2f2f2", tertiaryBorderColor: "#444444",
      lineColor: "#a0a0a0", textColor: "#f2f2f2", mainBkg: "#232323", nodeBorder: "#6a6a6a", clusterBkg: "#181818", clusterBorder: "#3a3a3a", titleColor: "#f2f2f2", edgeLabelBackground: "#141414", noteBkgColor: "#2c2c2c", noteTextColor: "#f2f2f2", noteBorderColor: "#555555", actorBkg: "#232323", actorTextColor: "#f2f2f2", signalColor: "#a0a0a0", signalTextColor: "#f2f2f2", labelBoxBkgColor: "#232323", activationBkgColor: "#3a3a3a",
      pie1: "#f2f2f2", pie2: "#a0a0a0", pie3: "#6a6a6a", pie4: "#c8c8c8", pie5: "#808080", pie6: "#4a4a4a", pieStrokeColor: "#141414", pieOuterStrokeColor: "#141414", pieSectionTextColor: "#101010", pieLegendTextColor: "#f2f2f2",
      ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => [[`cScale${i}`, ["#2c2c2c", "#3a3a3a", "#232323", "#444444"][i % 4]], [`cScaleLabel${i}`, "#f2f2f2"]]).flat()),
    },
  });
  return m;
}).catch((e: unknown) => { ready = null; throw e; }));

/**
 * A picture out of words. While a chat is still writing it, or when it can't be
 * read, the words themselves are shown.
 */
export function Diagram({ text, live }: { text: string; /** It is being typed beside this, so its words are on show already. */ live?: boolean }) {
  const [svg, setSvg] = useState(""), [bad, setBad] = useState(false), [big, setBig] = useState(false), [copied, setCopied] = useState(false), id = useId(), box = useRef<HTMLDialogElement>(null);
  const code = text.trim();
  useEffect(() => {
    if (!code) { setSvg(""); setBad(false); return; }
    let on = true;
    const t = setTimeout(async () => {
      try {
        const m = await load();
        if (!on) return;
        if (!(await m.parse(code, { suppressErrors: true }))) { if (on) { setBad(true); if (!live) setSvg(""); } return; }
        const r = await m.render(`dg-${++count}`, code);
        if (on) { setSvg(r.svg); setBad(false); }
      } catch { if (on) setBad(true); }
    }, 250);
    return () => { on = false; clearTimeout(t); };
  }, [code, live]);
  useEffect(() => { if (big) box.current?.showModal(); }, [big]);

  if (!svg) return live ? (bad ? <p className="dg-note">This can’t be drawn yet. It starts with a kind of diagram, such as “flowchart TD”.</p> : null) : <pre className="dg-words">{code}</pre>;
  const save = () => { const a = document.createElement("a"), u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); a.href = u; a.download = "diagram.svg"; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000); };
  const copy = () => void navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }, () => undefined);
  return (
    <figure className="dg" aria-labelledby={`${id}n`} onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) e.stopPropagation(); }}>
      <figcaption id={`${id}n`} className="sr-only">Diagram. In words: {code.slice(0, 600)}</figcaption>
      <div className="dg-pic" aria-hidden dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="dg-act">
        <button type="button" onClick={() => setBig(true)} aria-label="Larger" title="Larger"><Maximize2 aria-hidden /></button>
        {!live && <button type="button" onClick={copy} aria-label="Copy its words" title="Copy its words">{copied ? <Check aria-hidden /> : <Copy aria-hidden />}</button>}
        <button type="button" onClick={save} aria-label="Save the picture" title="Save the picture"><Download aria-hidden /></button>
      </div>
      {live && bad && <p className="dg-note">The last change can’t be drawn, so this is the one before it.</p>}
      {big && <dialog ref={box} className="dg-big" aria-label="Diagram" onClose={() => setBig(false)} onClick={(e) => { if (e.target === box.current) box.current?.close(); }}>
        <div className="dg-pic" dangerouslySetInnerHTML={{ __html: svg }} /><button type="button" className="act icon" onClick={() => box.current?.close()} aria-label="Close"><X aria-hidden /></button>
      </dialog>}
    </figure>
  );
}
