/** The readable text of a stored document, one block per line, at any depth. */
export function docText(node: unknown): string {
  if (Array.isArray(node)) return node.map(docText).filter(Boolean).join("\n");
  const n = node as { text?: unknown; content?: unknown; type?: string } | null;
  if (!n || typeof n !== "object") return "";
  if (typeof n.text === "string") return n.text;
  if (!Array.isArray(n.content)) return "";
  // A paragraph's own pieces are one sentence, cut up by bold and links.
  const inline = n.content.every((c) => typeof (c as { text?: unknown })?.text === "string");
  return n.content.map(docText).filter(Boolean).join(inline ? "" : "\n");
}
