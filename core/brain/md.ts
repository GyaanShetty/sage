/** A note as the editor keeps it, to Markdown and back, so a vault can come in and go out whole. */
export interface Doc { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: { type: string; attrs?: Record<string, unknown> }[]; content?: Doc[] }

/** Maths first: an underscore inside it is not italics. */
const INLINE = /(\$\$[^$\n]+\$\$|(?<![\\$\w])\$(?![\s$])(?:\\.|[^$\n\\])+?(?<!\s)\$(?![\d$])|\\\([^\n]+?\\\))|`([^`\n]+)`|\*\*(?=\S)([\s\S]*?\S)\*\*|~~(?=\S)([\s\S]*?\S)~~|(?<![\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)|(?<![\w_])_(?=[^\s_])([^_\n]*?[^\s_])_(?!\w)|!?\[([^\[\]\n]*)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+|\/(?![/\\])[^\s)]*)\)/g;

function inline(s: string, marks: NonNullable<Doc["marks"]> = []): Doc[] {
  const out: Doc[] = [], put = (text: string, more: NonNullable<Doc["marks"]> = []) => { if (text) out.push({ type: "text", text, ...(marks.length + more.length ? { marks: [...marks, ...more] } : {}) }); };
  let at = 0;
  for (const m of s.matchAll(INLINE)) {
    put(s.slice(at, m.index)); at = m.index + m[0].length;
    if (m[1] !== undefined) put(m[1]);
    else if (m[2] !== undefined) put(m[2], [{ type: "code" }]);
    else if (m[3] !== undefined) out.push(...inline(m[3], [...marks, { type: "bold" }]));
    else if (m[4] !== undefined) out.push(...inline(m[4], [...marks, { type: "strike" }]));
    else if (m[5] !== undefined || m[6] !== undefined) out.push(...inline((m[5] ?? m[6])!, [...marks, { type: "italic" }]));
    else put(m[7] || m[8], [{ type: "link", attrs: { href: m[8] } }]);
  }
  put(s.slice(at));
  return out;
}
const para = (s: string): Doc => { const c = inline(s); return { type: "paragraph", ...(c.length ? { content: c } : {}) }; };
const ITEM = /^(\s*)(?:([-*+•])|(\d+)[.)])\s+(?:\[([ xX])\]\s+)?(.*)$/;
const deep = (s: string) => s.replace(/\t/g, "    ").length;

/** One run of list lines, those further in belonging to the one above. */
function list(lines: string[], i: number): [Doc[], number] {
  const first = ITEM.exec(lines[i])!, base = deep(first[1]), out: Doc[] = [];
  while (i < lines.length) {
    const m = ITEM.exec(lines[i]);
    if (!m || deep(m[1]) < base) break;
    const kind = m[4] !== undefined ? "taskList" : m[2] ? "bulletList" : "orderedList";
    const item: Doc = { type: kind === "taskList" ? "taskItem" : "listItem", ...(kind === "taskList" ? { attrs: { checked: m[4] !== " " } } : {}), content: [para(m[5])] };
    i++;
    while (i < lines.length) {
      const n = ITEM.exec(lines[i]);
      if (n && deep(n[1]) > base + 1) { const [kids, to] = list(lines, i); item.content!.push(...kids); i = to; }
      else if (!n && lines[i].trim() && /^\s{2,}/.test(lines[i])) item.content!.push(para(lines[i++].trim()));
      else break;
    }
    const last = out[out.length - 1];
    if (last?.type === kind) last.content!.push(item);
    else out.push({ type: kind, ...(kind === "orderedList" ? { attrs: { start: Number(m[3]) || 1 } } : {}), content: [item] });
  }
  return [out, i];
}

export function mdToDoc(md: string): Doc {
  const lines = md.replace(/\r\n?/g, "\n").split("\n"), out: Doc[] = [];
  let i = 0;
  // Properties at the top of a file: only the tags mean anything here.
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, n) => n > 0 && l.trim() === "---");
    if (end > 0) {
      const head = lines.slice(1, end).join("\n"), m = /^tags:[ \t]*(.*(?:\n\s*-\s.*)*)/m.exec(head);
      const tags = (m?.[1] ?? "").split(/[\s,[\]"']+|(?:^|\n)\s*-\s/).map((t) => t.replace(/^#/, "").trim()).filter((t) => /^[\p{L}\d_/-]*\p{L}[\p{L}\d_/-]*$/u.test(t));
      if (tags.length) out.push(para(tags.map((t) => `#${t}`).join(" ")));
      i = end + 1;
    }
  }
  while (i < lines.length) {
    const l = lines[i];
    if (!l.trim()) { i++; continue; }
    const fence = /^\s*(```|~~~)\s*([\w+#-]*)/.exec(l);
    if (fence) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) body.push(lines[i]);
      i++;
      const text = body.join("\n");
      out.push({ type: "codeBlock", attrs: { language: fence[2] || null }, ...(text ? { content: [{ type: "text", text }] } : {}) });
      continue;
    }
    // Maths over several lines is one thing, so it is kept on one.
    const sum = /^\s*(\$\$|\\\[)(.*)$/.exec(l), shut = sum?.[1] === "$$" ? "$$" : "\\]";
    if (sum && !sum[2].includes(shut)) {
      const end = lines.findIndex((x, n) => n > i && x.includes(shut));
      if (end > 0 && end - i < 40) { const body = [sum[2], ...lines.slice(i + 1, end), lines[end].slice(0, lines[end].indexOf(shut))].map((x) => x.trim()).filter(Boolean).join(" "); out.push({ type: "paragraph", content: [{ type: "text", text: `$$${body}$$` }] }); i = end + 1; continue; }
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(l);
    if (h) { const c = inline(h[2]); out.push({ type: "heading", attrs: { level: Math.min(3, h[1].length) }, ...(c.length ? { content: c } : {}) }); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { out.push({ type: "horizontalRule" }); i++; continue; }
    if (/^\s*>/.test(l)) {
      const body: string[] = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) body.push(lines[i].replace(/^\s*>\s?/, ""));
      const c = mdToDoc(body.join("\n")).content!;
      out.push({ type: "blockquote", content: c.length ? c : [{ type: "paragraph" }] });
      continue;
    }
    if (ITEM.test(l)) { const [c, to] = list(lines, i); out.push(...c); i = to; continue; }
    out.push(para(l.trim())); i++;
  }
  return { type: "doc", content: out };
}

function words(c: Doc[] = []): string {
  return c.map((n) => {
    if (n.type === "hardBreak") return "\n";
    let s = n.text ?? "";
    const has = (t: string) => n.marks?.find((m) => m.type === t);
    if (has("code")) return `\`${s}\``;
    const [, a, core, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(s)!;
    if (!core) return s;
    s = core;
    if (has("italic")) s = `*${s}*`;
    if (has("bold")) s = `**${s}**`;
    if (has("strike")) s = `~~${s}~~`;
    const href = has("link")?.attrs?.href;
    return `${a}${typeof href === "string" ? `[${s}](${href})` : s}${b}`;
  }).join("");
}
function blocks(c: Doc[] = [], pad = ""): string[] {
  const out: string[] = [];
  for (const n of c) {
    const t = n.type;
    if (t === "heading") out.push(`${pad}${"#".repeat(Number(n.attrs?.level) || 1)} ${words(n.content)}`, "");
    else if (t === "horizontalRule") out.push(`${pad}---`, "");
    else if (t === "codeBlock") out.push(`${pad}\`\`\`${n.attrs?.language ?? ""}`, ...(n.content?.[0]?.text ?? "").split("\n").map((l) => pad + l), `${pad}\`\`\``, "");
    else if (t === "blockquote") { const b = blocks(n.content); while (b.at(-1) === "") b.pop(); out.push(...b.map((l) => `${pad}> ${l}`.trimEnd()), ""); }
    else if (t === "bulletList" || t === "orderedList" || t === "taskList") {
      (n.content ?? []).forEach((item, i) => {
        const mark = t === "taskList" ? `- [${item.attrs?.checked ? "x" : " "}] ` : t === "orderedList" ? `${(Number(n.attrs?.start) || 1) + i}. ` : "- ";
        const [first, ...rest] = item.content ?? [];
        out.push(`${pad}${mark}${words(first?.content)}`, ...blocks(rest, `${pad}    `).filter((l) => l !== ""));
      });
      if (!pad) out.push("");
    } else out.push(...`${words(n.content)}`.split("\n").map((l) => pad + l), "");
  }
  return out;
}
export const docToMd = (d: unknown): string => `${blocks((d as Doc | null)?.content).join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
