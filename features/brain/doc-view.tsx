import { Fragment, type ReactNode } from "react";
import { Diagram } from "@/components/diagram";
import { Maths } from "@/components/maths";
import { LINK } from "@/core/brain";
import type { Doc } from "@/core/brain/md";

/** Words with their [[links]] as buttons. */
export function Words({ text, onLink }: { text: string; onLink?: (title: string) => void }) {
  const out: ReactNode[] = []; let at = 0;
  for (const m of text.matchAll(LINK)) {
    out.push(text.slice(at, m.index)); at = m.index + m[0].length;
    const said = m[3] ?? m[1].trim();
    out.push(onLink ? <button key={m.index} type="button" className="bn-l" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onLink(m[1].trim()); }}>{said}</button> : <b key={m.index}>{said}</b>);
  }
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}{text.slice(at)}</>;
}

/** A note to read, without an editor behind it: twenty can stand on a board. */
export function DocView({ doc, onLink }: { doc: Doc; onLink?: (title: string) => void }): ReactNode {
  const kids = doc.content?.map((c, i) => <DocView key={i} doc={c} onLink={onLink} />);
  switch (doc.type) {
    case "text": {
      let el: ReactNode = <Maths text={doc.text ?? ""} words={(s) => <Words text={s} onLink={onLink} />} />;
      for (const m of doc.marks ?? []) el = m.type === "bold" ? <strong>{el}</strong> : m.type === "italic" ? <em>{el}</em> : m.type === "strike" ? <s>{el}</s> : m.type === "code" ? <code>{doc.text}</code> : m.type === "link" && /^(https?:|\/(?!\/))/.test(String(m.attrs?.href)) ? <a href={String(m.attrs!.href)} {...(String(m.attrs!.href).startsWith("/") ? {} : { target: "_blank", rel: "noreferrer noopener" })} onPointerDown={(e) => e.stopPropagation()}>{el}</a> : el;
      return el;
    }
    case "heading": return <p className="h">{kids}</p>;
    case "bulletList": case "taskList": return <ul className={doc.type === "taskList" ? "do" : ""}>{kids}</ul>;
    case "orderedList": return <ol start={Number(doc.attrs?.start) || 1}>{kids}</ol>;
    case "taskItem": return <li className={doc.attrs?.checked ? "done" : ""}><i aria-hidden />{kids}</li>;
    case "listItem": return <li>{kids}</li>;
    case "blockquote": return <blockquote>{kids}</blockquote>;
    case "codeBlock": return doc.attrs?.language === "mermaid" ? <Diagram text={doc.content?.[0]?.text ?? ""} /> : <pre>{doc.content?.[0]?.text}</pre>;
    case "horizontalRule": return <hr />;
    case "hardBreak": return <br />;
    case "paragraph": return <p>{kids}</p>;
    default: return <>{kids}</>;
  }
}
