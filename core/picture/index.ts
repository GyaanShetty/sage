/** Turning "anything" into one picture. What to look for is worked out here; fetching it is the browser's job. */

export interface Plan {
  /** What it is called, short enough to set in type while it is being drawn. */
  name: string;
  /** What a drawing of it should show: one thing, seen clearly. */
  see: string;
  /** The Wikipedia article whose picture would do. Empty when there isn't one. */
  article: string;
  /** Somebody who lives or lived is only ever shown by a photograph of them. */
  person: boolean;
  /** Which to try first. */
  first: "draw" | "photo";
}

const tidy = (s: string, most: number) => s.replace(/\s+/g, " ").trim().slice(0, most).trim();
const LEAD = /^(?:please\s+|hey\s+sage[,\s]+|sage[,\s]+)?(?:can you\s+|could you\s+)?/i;
const ASKS = /^(?:draw|sketch|paint|imagine|become|turn into|morph into|change into|make (?:it|the art|the picture)(?: into)?|(?:show|give)(?: me)? (?:a |an |the )?(?:picture|photo|image|drawing|ascii(?: art)?) of|(?:a |an )?(?:picture|photo|image|drawing|ascii(?: art)?) of|ascii)\s+(.+)$/i;
/** A diagram goes on a whiteboard and a chart is made of figures. Neither is a picture of something. */
const OTHER = /^(?:up|money|cash|conclusions?)\b|\b(?:diagram|flow ?chart|flow|mind ?map|chart|graph|whiteboard|timeline|spending|steps|sleep)\b/i;

/** "draw a tiger" gives "a tiger". Nothing, when it isn't asking for a picture. */
export function readAsk(text: string): string | null {
  const m = text.trim().replace(LEAD, "").match(ASKS), of = m ? tidy(m[1].replace(/[.!?]+$/, ""), 160) : "";
  return of.length > 1 && !OTHER.test(of) ? of : null;
}

const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
export const nameOf = (ask: string) => cap(tidy(ask.replace(/^(?:a|an|the|some)\s+/i, ""), 40));

/** A name cut to what can be set as one word: as many whole words as go in twelve letters, or the longest there is. */
export function setAs(name: string): string {
  const words = name.split(/\s+/).filter(Boolean); let out = "";
  for (const w of words) { const more = out ? `${out} ${w}` : w; if (more.length > 12) break; out = more; }
  return (out || [...words].sort((a, b) => b.length - a.length)[0] || "").slice(0, 12);
}

/** What is done with no model to ask. A person can't be told from a thing, so a photograph is looked for first. */
export const planByRule = (ask: string): Plan => ({ name: nameOf(ask), see: tidy(ask, 200), article: nameOf(ask), person: false, first: "photo" });

export function tidyPlan(ask: string, p: Partial<Plan>): Plan {
  const person = p.person === true, article = tidy(p.article ?? "", 90);
  return { name: cap(tidy(p.name ?? "", 40)) || nameOf(ask), see: tidy(p.see ?? "", 260) || tidy(ask, 200), article, person, first: person ? "photo" : "draw" };
}

/** Characters can only show light and dark, so it is asked for as light standing in the dark. */
export const promptOf = (see: string) => `${see}, single subject centred and filling the frame, nothing else in it, isolated on a pure black background, dramatic side light, high contrast black and white studio photograph, no text`;

export const drawUrl = (see: string, seed: number) =>
  `https://image.pollinations.ai/prompt/${encodeURIComponent(promptOf(see)).replace(/'/g, "%27")}?${new URLSearchParams({ width: "640", height: "640", seed: String(seed), safe: "true", private: "true" })}`;

/** Only pictures that are free to use. An exact title for a person, so nobody is shown as somebody else. */
export const articleUrl = (title: string, exact: boolean) =>
  `https://en.wikipedia.org/w/api.php?${new URLSearchParams({ action: "query", ...(exact ? { titles: title, redirects: "1" } : { generator: "search", gsrsearch: title, gsrlimit: "4" }), prop: "pageimages|info", inprop: "url", piprop: "thumbnail", pithumbsize: "640", pilicense: "free", format: "json", formatversion: "2", origin: "*" })}`;

export interface Found { title: string; src: string; href: string }
export function readArticles(j: unknown): Found[] {
  const pages = (j as { query?: { pages?: { title?: string; index?: number; missing?: boolean; fullurl?: string; thumbnail?: { source?: string } }[] } } | null)?.query?.pages;
  if (!Array.isArray(pages)) return [];
  return [...pages].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).flatMap((p) => {
    const src = p.thumbnail?.source ?? "", href = p.fullurl ?? "";
    // Flags, crests and maps come as drawings with nothing in them to light.
    return !p.missing && p.title && /^https:\/\/[a-z]+\.wikimedia\.org\//.test(src) && !/\.svg/i.test(src) ? [{ title: p.title, src, href: /^https:\/\/en\.wikipedia\.org\//.test(href) ? href : "" }] : [];
  });
}
