/**
 * How the news page is laid out from what came in.
 *
 * Half the papers send no picture. Those are lines and the rest are cards, so
 * nothing stands in a grid with a hole where its photograph should be.
 */
export interface Story { source: string; title: string; link: string; published: number; image?: string }

export function frontPage(items: Story[], opts: { from?: string | null; find?: string; topic?: string | null; bad?: ReadonlySet<string> } = {}) {
  const words = (opts.find ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const shown = items.filter((s) => (!opts.from || s.source === opts.from) && (!opts.topic || about(s, opts.topic)) && words.every((w) => `${s.title} ${s.source}`.toLowerCase().includes(w)));
  const pictured = (s: Story) => !!s.image && !opts.bad?.has(s.image);
  const cards = shown.filter(pictured), lines = shown.filter((s) => !pictured(s));
  return { lead: cards[0] ?? null, beside: cards.slice(1, 4), cards: cards.slice(4), lines, total: shown.length };
}

/** Papers in the order they have most to say. */
export function papers(items: Story[]): { name: string; n: number }[] {
  const by = new Map<string, number>();
  for (const s of items) by.set(s.source, (by.get(s.source) ?? 0) + 1);
  return [...by].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name));
}

/**
 * Whether a headline is about something followed. Words match from their first
 * letter, and a word of three letters or fewer has to be the whole word, or
 * following "AI" would bring in everything that was "said".
 */
export function about(s: { title: string }, topic: string): boolean {
  const said = s.title.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [], want = topic.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return want.length > 0 && want.every((w) => said.some((x) => (w.length <= 3 ? x === w : x.startsWith(w))));
}

export function tidyTopics(raw: unknown): string[] {
  const out: string[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const t = typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, 40) : "";
    if (/[\p{L}\p{N}]/u.test(t) && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  }
  return out.slice(0, 16);
}
