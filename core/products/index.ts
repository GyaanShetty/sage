/**
 * Running the things you make.
 *
 * A product is one row. What is wrong with it, what it could become, what
 * shipped, and every unit that came in or went out are rows of their own, and
 * the figures on its card are added up from those each time: stock is what came
 * in less what went out, never a number somebody has to remember to change.
 */

export const SORTS = [
  { id: "app", label: "App or site" }, { id: "goods", label: "Something physical" },
  { id: "service", label: "Service" }, { id: "content", label: "Course, book or file" },
] as const;
export type Sort = (typeof SORTS)[number]["id"];
export const STAGES = ["idea", "building", "live", "paused", "retired"] as const;
export type Stage = (typeof STAGES)[number];
export const LANES = ["now", "next", "later", "done"] as const;
export type Lane = (typeof LANES)[number];
export const WHATS = ["issue", "idea", "release"] as const;
export type What = (typeof WHATS)[number];
export const REASONS = ["sale", "restock", "return", "count"] as const;
export type Reason = (typeof REASONS)[number];

export interface Product { id: string; name: string; sort: Sort; stage: Stage; about?: string; url?: string; repo?: string; price?: number; cost?: number; reorder?: number; at: string }
export interface Work {
  id: string; product: string; what: What; title: string; lane: Lane;
  /** 1 small to 3 large. */
  gain: number; effort: number;
  version?: string; at: string; done?: string;
}
/** `qty` is signed: what came in is positive, what went out is negative. */
export interface Move { id: string; product: string; reason: Reason; qty: number; price?: number; note?: string; at: string }
export interface Ping { at: string; up: boolean; ms: number; status: number }
export interface RepoFacts { pushed: string; issues: number; stars: number; language: string | null; private: boolean; release: { name: string; at: string } | null }

const DAY = 86_400_000;

/** Large gain for little effort first; of two the same, the older. */
export const rank = (a: Work, b: Work): number => b.gain / b.effort - a.gain / a.effort || a.at.localeCompare(b.at);

export interface Trading { stock: number | null; sold: number; revenue: number; margin: number | null; sold30: number; revenue30: number; daysLeft: number | null; days: { day: string; qty: number }[] }

export function trading(p: Product, moves: Move[], now = Date.now()): Trading {
  const mine = moves.filter((m) => m.product === p.id), sales = mine.filter((m) => m.reason === "sale"), back = mine.filter((m) => m.reason === "return");
  const units = (l: Move[]) => l.reduce((a, m) => a + Math.abs(m.qty), 0), money = (l: Move[]) => l.reduce((a, m) => a + Math.abs(m.qty) * (m.price ?? p.price ?? 0), 0);
  const recent = (l: Move[]) => l.filter((m) => Date.parse(m.at) > now - 30 * DAY);
  const sold = units(sales) - units(back), sold30 = units(recent(sales)) - units(recent(back));
  const stock = p.sort === "goods" ? mine.reduce((a, m) => a + m.qty, 0) : null;
  const by = new Map<string, number>();
  for (const m of sales) { const d = m.at.slice(0, 10); by.set(d, (by.get(d) ?? 0) + Math.abs(m.qty)); }
  return {
    stock, sold, revenue: money(sales) - money(back), sold30, revenue30: money(recent(sales)) - money(recent(back)),
    margin: p.price && p.cost !== undefined ? ((p.price - p.cost) / p.price) * 100 : null,
    daysLeft: stock !== null && sold30 > 0 ? Math.floor(Math.max(0, stock) / (sold30 / 30)) : null,
    days: Array.from({ length: 30 }, (_, i) => { const day = new Date(now - (29 - i) * DAY).toISOString().slice(0, 10); return { day, qty: by.get(day) ?? 0 }; }),
  };
}

export interface Uptime { up: boolean; since: string | null; share: number; ms: number; pings: Ping[] }

/** From the last readings, oldest first. Null when it has never been looked at. */
export function uptime(pings: Ping[]): Uptime | null {
  if (!pings.length) return null;
  const last = pings[pings.length - 1];
  let i = pings.length - 1;
  while (i > 0 && pings[i - 1].up === last.up) i--;
  const good = pings.filter((p) => p.up).map((p) => p.ms).sort((a, b) => a - b);
  return { up: last.up, since: pings[i].at, share: (good.length / pings.length) * 100, ms: good.length ? good[good.length >> 1] : 0, pings };
}

export interface Card extends Product { work: Work[]; moves: Move[]; trading: Trading; uptime: Uptime | null; facts: RepoFacts | null; shipped: Work | null; flags: Flag[] }
export interface Flag { text: string; late: boolean }

/** What is worth knowing about it, worst first. */
export function flagsOf(p: Product, work: Work[], t: Trading, u: Uptime | null, now = Date.now()): Flag[] {
  const out: Flag[] = [];
  if (u && !u.up) out.push({ text: "Not answering", late: true });
  if (t.stock !== null && t.stock < 0) out.push({ text: `${-t.stock} more sold than were ever in stock`, late: true });
  else if (t.stock === 0 && t.sold > 0) out.push({ text: "Out of stock", late: true });
  else if (t.stock !== null && p.reorder !== undefined && t.stock <= p.reorder && t.stock > 0) out.push({ text: `${t.stock} left, time to reorder`, late: true });
  if (t.margin !== null && t.margin < 0) out.push({ text: "Sold for less than it costs", late: true });
  const bugs = work.filter((w) => w.what === "issue" && w.lane !== "done");
  if (bugs.length) out.push({ text: `${bugs.length} open issue${bugs.length === 1 ? "" : "s"}`, late: false });
  const last = work.filter((w) => w.what === "release").map((w) => Date.parse(w.done ?? w.at)).sort((a, b) => b - a)[0];
  if (p.stage === "live" && last && now - last > 60 * DAY && work.some((w) => w.lane === "now")) out.push({ text: `Nothing shipped in ${Math.round((now - last) / DAY)} days`, late: false });
  return out;
}

export function card(p: Product, work: Work[], moves: Move[], pings: Ping[], facts: RepoFacts | null, now = Date.now()): Card {
  const mine = work.filter((w) => w.product === p.id).sort(rank), t = trading(p, moves, now), u = uptime(pings);
  const shipped = mine.filter((w) => w.what === "release").sort((a, b) => (b.done ?? b.at).localeCompare(a.done ?? a.at))[0] ?? null;
  return { ...p, work: mine, moves: moves.filter((m) => m.product === p.id).slice(0, 40), trading: t, uptime: u, facts, shipped, flags: flagsOf(p, mine, t, u, now) };
}

/** Release notes, from what was finished since the last one. */
export function notesSince(work: Work[], since: string | null): string {
  const done = work.filter((w) => w.what !== "release" && w.lane === "done" && (!since || (w.done ?? w.at) > since));
  const part = (title: string, what: What) => { const l = done.filter((w) => w.what === what); return l.length ? `${title}\n${l.map((w) => `- ${w.title}`).join("\n")}` : ""; };
  return [part("New", "idea"), part("Fixed", "issue")].filter(Boolean).join("\n\n");
}

/** The address of a repository, however it was pasted. */
export function repoName(s: string): string | null {
  const m = s.trim().replace(/\.git$/, "").match(/^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([\w.-]+\/[\w.-]+)\/?$/i);
  return m && !/^\.+$/.test(m[1].split("/")[1]) ? m[1] : null;
}

/** Keep about two days of half-hourly looks. */
export const KEEP_PINGS = 96;

const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).map((w) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w));
/** Which product a phrase opens with, and what it goes on to say. The longest name wins. */
export function named<T extends { name: string }>(list: T[], said: string): { of: T; rest: string } | null {
  const parts = said.trim().split(/\s+/);
  let best: { of: T; n: number } | null = null;
  for (const p of list) {
    const want = words(p.name), n = want.length;
    if (!n || n > parts.length || n <= (best?.n ?? 0)) continue;
    if (words(parts.slice(0, n).join(" ")).join(" ") === want.join(" ")) best = { of: p, n };
  }
  // One distinctive word is enough when only one product has it: "lamp" for "Desk lamp".
  if (!best) {
    const [first] = words(parts[0] ?? ""), hits = first ? list.filter((p) => words(p.name).includes(first)) : [];
    if (hits.length === 1) best = { of: hits[0], n: 1 };
  }
  return best && { of: best.of, rest: parts.slice(best.n).join(" ").replace(/^[:,\s-]+/, "") };
}
