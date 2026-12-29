/** A problem's text, cut into the parts it is read in. */
export type Part = { kind: "text"; text: string } | { kind: "example"; title: string; rows: { k: string; v: string }[]; rest: string } | { kind: "limits"; items: string[] };

/**
 * The statement arrives as one run of text with its headings inline. Examples
 * and limits are found by those headings; whatever they do not cover stays as
 * written, so a problem laid out some other way is still all there.
 */
export function readStatement(text: string): Part[] {
  const blocks = text.replace(/[\u200b\ufeff]/g, "").replace(/[ \t\u00a0]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().split(/\n(?=\s*(?:Example\s*\d*\s*:|Constraints\s*:|Follow[- ]up\s*:))/i);
  const out: Part[] = [];
  for (const b of blocks) {
    const body = b.trim(), ex = /^(Example\s*\d*)\s*:\s*/i.exec(body), lim = /^Constraints\s*:\s*/i.exec(body);
    if (ex) {
      const rows: { k: string; v: string }[] = [], rest: string[] = [];
      for (const line of body.slice(ex[0].length).split("\n").map((l) => l.trim()).filter(Boolean)) {
        const m = /^(Input|Output|Explanation)\s*:?\s*(.*)$/i.exec(line);
        if (m) rows.push({ k: m[1], v: m[2] });
        else if (rows.length) rows[rows.length - 1].v = `${rows[rows.length - 1].v}\n${line}`.trim();
        else rest.push(line);
      }
      out.push({ kind: "example", title: ex[1], rows, rest: rest.join("\n") });
    } else if (lim) out.push({ kind: "limits", items: body.slice(lim[0].length).split("\n").map((l) => l.trim()).filter(Boolean) });
    else if (body) for (const p of body.split(/\n\s*\n/)) if (p.trim()) out.push({ kind: "text", text: p.trim() });
  }
  return out;
}
