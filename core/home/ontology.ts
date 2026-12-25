/**
 * Everything SAGE holds, as one picture.
 *
 * Every memory, note, source, task and logged fact is a point. Its direction
 * is what kind of thing it is; its distance from the middle is how long ago it
 * happened. That is the whole encoding, and it means the shape of the cloud is
 * a reading: a sector that is all rim is something he used to do.
 *
 * Pure. The reading is in ./read.
 */

export const KINDS = ["memory", "note", "source", "task", "money", "body", "study", "code", "choice", "place"] as const;
export type Kind = (typeof KINDS)[number];

export const KIND_NAME: Record<Kind, string> = {
  memory: "Memories", note: "Notes", source: "Sources", task: "Tasks", money: "Money",
  body: "Body", study: "Study", code: "Code", choice: "Decisions", place: "Places",
};

export interface Point { id: string; kind: Kind; label: string; at: string; href: string }

/** Which logged facts are about him, and where each one is read. Everything
 *  else in the Event table is SAGE talking to itself. */
export const FACTS: Record<string, { kind: Kind; href: string }> = {
  "task.done": { kind: "task", href: "/workspace" },
  "finance.expense": { kind: "money", href: "/budget" },
  "portfolio.trade": { kind: "money", href: "/portfolio" },
  "portfolio.holding": { kind: "money", href: "/portfolio" },
  "health.workout": { kind: "body", href: "/health" },
  "habit.tick": { kind: "body", href: "/habits" },
  "study.session": { kind: "study", href: "/study" },
  "study.subject": { kind: "study", href: "/study" },
  "focus.session": { kind: "study", href: "/study" },
  "skill.node": { kind: "study", href: "/education" },
  "review.card": { kind: "study", href: "/review" },
  "exam.question": { kind: "study", href: "/exam" },
  "feynman.concept": { kind: "study", href: "/study" },
  "education.log": { kind: "study", href: "/education" },
  "code.push": { kind: "code", href: "/push" },
  "coding.attempt": { kind: "code", href: "/code" },
  "decision.entry": { kind: "choice", href: "/decisions" },
  "career.application": { kind: "choice", href: "/career" },
  "research.brief": { kind: "source", href: "/read" },
  "link.saved": { kind: "source", href: "/knowledge" },
  "journal.entry": { kind: "note", href: "/workspace" },
  "place.saved": { kind: "place", href: "/atlas" },
};

const NAMES = ["title", "name", "habit", "text", "question", "prompt", "concept", "merchant", "company", "topic", "label", "symbol", "path", "type", "category", "note"];

/** The most name-like thing in a payload whose shape we do not control. */
export function labelOf(payload: unknown, fallback: string): string {
  const p = (payload ?? {}) as Record<string, unknown>;
  for (const k of NAMES) {
    const v = p[k];
    if (typeof v === "string" && v.trim()) return v.trim().replace(/\s+/g, " ").slice(0, 80);
  }
  return fallback;
}

const STOP = new Set("the a an and or of to in on for with is are was were be been this that these those you your my me we our it its as at by from into about over under not no yes have has had do does did will would can could should than then them they what when where which who how why new using use make made more most some".split(" "));

export function terms(text: string): string[] {
  return [...new Set((text.toLowerCase().match(/[a-z][a-z0-9+#-]{3,}/g) ?? []).filter((w) => !STOP.has(w)))];
}

/**
 * Lines between points that share a word.
 *
 * Common words are dropped: a term on a fifth of the points connects
 * everything to everything and says nothing. Each point keeps a few lines at
 * most so the picture stays a picture.
 */
export function connect(points: Point[], perPoint = 3): [number, number][] {
  const by = new Map<string, number[]>();
  points.forEach((p, i) => { for (const t of terms(p.label)) by.set(t, [...(by.get(t) ?? []), i]); });
  const ceiling = Math.max(4, Math.floor(points.length / 5));
  const degree = new Array<number>(points.length).fill(0);
  const seen = new Set<string>();
  const edges: [number, number][] = [];
  // Rarest first, because a word only two things share is the best reason to join them.
  for (const [, list] of [...by].filter(([, l]) => l.length > 1 && l.length <= ceiling).sort((a, b) => a[1].length - b[1].length)) {
    for (let k = 1; k < list.length; k++) {
      const a = list[k - 1], b = list[k];
      const key = `${a}:${b}`;
      if (seen.has(key) || degree[a] >= perPoint || degree[b] >= perPoint) continue;
      seen.add(key); degree[a]++; degree[b]++;
      edges.push([a, b]);
    }
  }
  return edges;
}

const DAY = 86_400_000;

/** A number from 0 to 1 that is always the same for the same string. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return (h >>> 0) / 4294967296;
}

/** Rings on the picture, so distance can be read and not just felt. */
export const RINGS: { days: number; label: string }[] = [
  { days: 1, label: "today" }, { days: 7, label: "a week" }, { days: 30, label: "a month" },
  { days: 120, label: "four months" }, { days: 365, label: "a year" },
];
const CORE = 0.17;
const HORIZON = 365;

/** Age to distance, in fractions of the picture's radius. Logarithmic: the
 *  difference between today and yesterday matters more than May and June. */
export function radiusFor(days: number): number {
  const d = Math.min(Math.max(days, 0), HORIZON);
  return CORE + (1 - CORE) * (Math.log1p(d) / Math.log1p(HORIZON));
}

export interface Spot { x: number; y: number }
export interface Sector { kind: Kind; from: number; to: number; count: number }

export function arrange(points: Point[], now = Date.now()): { spots: Spot[]; sectors: Sector[] } {
  const counts = new Map<Kind, number>();
  for (const p of points) counts.set(p.kind, (counts.get(p.kind) ?? 0) + 1);
  const present = KINDS.filter((k) => counts.has(k));
  // By square root, with a floor: nine hundred expenses should not squeeze
  // three decisions down to a line.
  const share = present.map((k) => Math.max(Math.sqrt(counts.get(k)!), 2.2));
  const total = share.reduce((a, b) => a + b, 0) || 1;
  let angle = -Math.PI / 2;
  const sectors = present.map((kind, i) => {
    const from = angle;
    angle += (share[i] / total) * Math.PI * 2;
    return { kind, from, to: angle, count: counts.get(kind)! };
  });
  const by = new Map(sectors.map((s) => [s.kind, s]));
  const spots = points.map((p) => {
    const s = by.get(p.kind)!;
    const pad = (s.to - s.from) * 0.07;
    const a = s.from + pad + hash01(p.id) * (s.to - s.from - pad * 2);
    const days = Math.max(0, (now - Date.parse(p.at)) / DAY);
    // A little noise, or everything saved by one import sits on one arc.
    const r = Math.min(1.03, radiusFor(days) + (hash01(`${p.id}r`) - 0.5) * 0.07);
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  });
  return { spots, sectors };
}

/** Local wall-clock parts, without building a formatter per row. */
export function localParts(tz: string): (iso: string) => { hour: number; weekday: number; day: string } {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  return (iso) => {
    const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
    const day = `${p.year}-${p.month}-${p.day}`;
    return { hour: Number(p.hour), weekday: (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7, day };
  };
}

/** [week][hour], oldest week first: the ground the terrain is drawn from. */
export function terrain(stamps: string[], weeks: number, tz: string, now = new Date()): number[][] {
  const grid = Array.from({ length: weeks }, () => new Array<number>(24).fill(0));
  const part = localParts(tz);
  for (const at of stamps) {
    const ago = Math.floor((now.getTime() - Date.parse(at)) / (7 * DAY));
    if (ago < 0 || ago >= weeks) continue;
    grid[weeks - 1 - ago][part(at).hour]++;
  }
  return grid;
}

/** [weekday][hour], Monday first. */
export function weekHours(stamps: string[], tz: string): number[][] {
  const grid = Array.from({ length: 7 }, () => new Array<number>(24).fill(0));
  const part = localParts(tz);
  for (const at of stamps) { const p = part(at); grid[p.weekday][p.hour]++; }
  return grid;
}

export interface Balance { kind: Kind; week: number; usual: number }

/** This week against his own ordinary week — eight of them, not a target
 *  somebody made up. */
export function balance(points: Pick<Point, "kind" | "at">[], now = Date.now()): Balance[] {
  const week = 7 * DAY;
  return KINDS.map((kind) => {
    let cur = 0, prior = 0;
    for (const p of points) {
      if (p.kind !== kind) continue;
      const age = now - Date.parse(p.at);
      if (age < 0) continue;
      if (age < week) cur++;
      else if (age < 9 * week) prior++;
    }
    return { kind, week: cur, usual: prior / 8 };
  }).filter((b) => b.week > 0 || b.usual > 0);
}
