import { LAYERS, type LayerId } from "./synth";

/** What can be playing, how it is described, and how a few words become one. */
export { LAYERS, type LayerId };

/** One sound in a mix. Everything runs from nought to one but the side, which runs from left to right. */
export interface Layer { level: number; tone: number; pace: number; drift: number; side: number }
export interface Mix { name: string; /** Nought is light, one is dark. */ shade: number; layers: Partial<Record<LayerId, Layer>>; /** Decibels: deep, low, middle, high, air. */ eq: number[]; width: number }
export interface Station { id: string; name: string; url: string; from: string; tags: string[] }
export interface Tube { id: string; list?: string; name: string }
export interface Kept { mixes: Mix[]; stations: Station[]; tubes: Tube[] }

export const NAMES: Record<LayerId, string> = { noise: "Noise", rain: "Rain", thunder: "Thunder", sea: "Sea", wind: "Wind", stream: "Stream", fire: "Fire", night: "Crickets", fan: "Fan", train: "Train", vinyl: "Vinyl", pad: "Chords" };
export const BANDS = [["Deep", 60], ["Low", 200], ["Middle", 800], ["High", 3000], ["Air", 9000]] as const;
export const SHADES = [[0, "Light"], [0.333, "Light brown"], [0.667, "Brown"], [1, "Dark"]] as const;
export const shadeName = (s: number): string => SHADES.reduce((a, b) => (Math.abs(b[0] - s) < Math.abs(a[0] - s) ? b : a))[1];
export const MOST = 40;

const flat = () => [0, 0, 0, 0, 0];
export const START: Layer = { level: 0.6, tone: 1, pace: 0.5, drift: 0.15, side: 0.5 };
export const layer = (more: Partial<Layer> = {}): Layer => ({ ...START, ...more });
const mix = (name: string, shade: number, layers: Partial<Record<LayerId, Partial<Layer>>>, more: Partial<Mix> = {}): Mix =>
  ({ name, shade, layers: Object.fromEntries(Object.entries(layers).map(([k, v]) => [k, layer(v)])), eq: flat(), width: 0.8, ...more });

export const READY: readonly Mix[] = [
  mix("Light", 0, { noise: { level: 0.5 } }),
  mix("Light brown", 0.333, { noise: {} }),
  mix("Brown", 0.667, { noise: { level: 0.7 } }),
  mix("Dark", 1, { noise: { level: 0.85 } }),
  mix("Rain on the roof", 0.62, { rain: { level: 0.65, tone: 0.72 }, noise: { level: 0.38 } }),
  mix("Storm at night", 0.9, { rain: { level: 0.6 }, thunder: { level: 0.8 }, wind: { level: 0.35 }, noise: { level: 0.4 } }),
  mix("Sea after dark", 0.95, { sea: { level: 0.75 }, noise: { level: 0.3 }, wind: { level: 0.22 } }),
  mix("Fireside", 0.85, { fire: { level: 0.75 }, wind: { level: 0.3, tone: 0.5 }, noise: { level: 0.25 } }),
  mix("Night train", 0.9, { train: { level: 0.75 }, rain: { level: 0.28, tone: 0.5 }, noise: { level: 0.35 } }),
  mix("Up in the hills", 0.5, { stream: { level: 0.5 }, night: { level: 0.32 }, wind: { level: 0.3 } }),
  mix("Deep work", 0.78, { noise: { level: 0.6 }, pad: { level: 0.4, tone: 0.6 } }),
  mix("Old record", 0.7, { pad: { level: 0.6 }, vinyl: { level: 0.5 }, rain: { level: 0.25 } }),
];

const num = (v: unknown, lo: number, hi: number, or: number) => { const n = typeof v === "number" && Number.isFinite(v) ? v : or; return Math.round(Math.min(hi, Math.max(lo, n)) * 1000) / 1000; };
const words = (v: unknown, most: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, most) : "");

/** Anything at all, made into a mix that can be played. */
export function tidyMix(raw: unknown): Mix {
  const m = (raw && typeof raw === "object" ? raw : {}) as Partial<Mix>, given = (m.layers && typeof m.layers === "object" ? m.layers : {}) as Record<string, Partial<Layer> | undefined>;
  const layers: Mix["layers"] = {};
  for (const id of LAYERS) {
    const l = given[id]; if (!l || typeof l !== "object") continue;
    layers[id] = { level: num(l.level, 0, 1, START.level), tone: num(l.tone, 0, 1, START.tone), pace: num(l.pace, 0, 1, START.pace), drift: num(l.drift, 0, 1, START.drift), side: num(l.side, 0, 1, START.side) };
  }
  return { name: words(m.name, 40) || "Untitled", shade: num(m.shade, 0, 1, 0.667), layers, eq: flat().map((_, i) => num(Array.isArray(m.eq) ? m.eq[i] : 0, -12, 12, 0)), width: num(m.width, 0, 1, 0.8) };
}

const web = (v: unknown): string | null => { try { const u = new URL(String(v)); return u.protocol === "https:" ? u.href : null; } catch { return null; } };
export function tidyStation(raw: unknown): Station | null {
  const s = (raw ?? {}) as Partial<Station>, url = web(s.url), name = words(s.name, 80), id = words(s.id, 60);
  return url && name && id ? { id, name, url, from: words(s.from, 60), tags: (Array.isArray(s.tags) ? s.tags : []).map((t) => words(t, 24)).filter(Boolean).slice(0, 4) } : null;
}
export function tidyTube(raw: unknown): Tube | null {
  const t = (raw ?? {}) as Partial<Tube>, id = /^[\w-]{11}$/.test(String(t.id ?? "")) ? String(t.id) : "", list = /^[\w-]{12,64}$/.test(String(t.list ?? "")) ? String(t.list) : undefined;
  return id || list ? { id, ...(list ? { list } : {}), name: words(t.name, 100) || "YouTube" } : null;
}
export function tidyKept(raw: unknown): Kept {
  const k = (raw ?? {}) as Partial<Kept>, only = <T,>(xs: (T | null)[], key: (x: T) => string): T[] => [...new Map(xs.filter((x): x is T => x !== null).map((x) => [key(x), x])).values()].slice(0, MOST);
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return { mixes: only(list(k.mixes).map((m) => tidyMix(m)), (m) => m.name.toLowerCase()), stations: only(list(k.stations).map(tidyStation), (s) => s.id), tubes: only(list(k.tubes).map(tidyTube), (t) => t.list ?? t.id) };
}

/** The video, the list, or both, out of any address YouTube hands out. */
export function readTube(text: string): { id: string; list?: string } | null {
  const s = text.trim(); if (/^[\w-]{11}$/.test(s)) return { id: s };
  let u: URL; try { u = new URL(/^https?:/i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = u.hostname.replace(/^(www|m|music)\./, "");
  if (!["youtube.com", "youtu.be", "youtube-nocookie.com"].includes(host)) return null;
  const parts = u.pathname.split("/").filter(Boolean), id = host === "youtu.be" ? parts[0] : ["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : u.searchParams.get("v");
  const t = tidyTube({ id: id ?? "", list: u.searchParams.get("list") ?? undefined });
  return t ? { id: t.id, ...(t.list ? { list: t.list } : {}) } : null;
}

/* ── in words ─────────────────────────────────────────────────────────────── */

const HEARD: [LayerId, RegExp][] = [
  ["rain", /\brain(?:s|ing|y|fall)?\b|\bmonsoon\b|\bdrizzl\w*|\bshower\b/], ["thunder", /\bthunder\w*|\bstorm\w*|\blightning\b/], ["sea", /\bsea(?:side)?\b|\bocean\b|\bwaves?\b|\bbeach\b|\bsurf\b|\bshore\b/],
  ["wind", /\bwind(?:y)?\b|\bbreeze\b|\bgusts?\b|\bmountains?\b|\bhills?\b/], ["stream", /\bstream\b|\briver\b|\bbrook\b|\bwaterfall\b|\bcreek\b/], ["fire", /\bfire(?:place|side)?\b|\bcampfire\b|\bcrackl\w*\s+(?:wood|logs?)|\bbonfire\b/],
  ["night", /\bcrickets?\b|\bforest\b|\bjungle\b|\bvillage\b|\binsects?\b/], ["fan", /\bfan\b|\bair\s?con\w*|\bac\b|\bplane\b|\baero?plane\b|\bhum\b/], ["train", /\btrains?\b|\brailway\b|\bmetro\b|\btracks\b/],
  ["vinyl", /\bvinyl\b|\brecord\b|\blo-?fi\b|\bcrackle\b/], ["pad", /\bchords?\b|\bpads?\b|\bmusic(?:al)?\b|\bdrone\b|\blo-?fi\b|\bdreamy\b|\bspace\b/],
  ["noise", /\bnoise\b|\bbrown\b|\bpink\b|\bwhite\b|\bstatic\b|\bdeep work\b/],
];

/** A few plain words as a mix, without asking anyone. Null when none of them is a sound. */
export function mixFromWords(text: string): Mix | null {
  const s = text.toLowerCase().replace(/\s+/g, " ").trim(); if (!s) return null;
  const named = READY.find((m) => s === m.name.toLowerCase() || s === `${m.name.toLowerCase()} noise`); if (named) return structuredClone(named);
  const all = HEARD.filter(([, r]) => r.test(s)); if (!all.length) return null;
  // "Fan noise" is a fan. The steady noise is meant when it is alone or given a colour.
  const found = all.filter(([id]) => id !== "noise" || all.length === 1 || /\b(?:brown|pink|white|static|deep work)\b/.test(s));
  const shade = /\b(?:light|soft|pale)[- ]brown|\bpink\b/.test(s) ? 0.333 : /\bdark|\bdeep|\bblack\b/.test(s) ? 1 : /\bbrown\b/.test(s) ? 0.667 : /\bwhite\b|\blight\b|\bbright\b/.test(s) ? 0 : 0.7;
  const layers: Mix["layers"] = {};
  for (const [id, r] of found) {
    const m = r.exec(s)!, near = s.slice(Math.max(0, m.index - 22), m.index).split(/,|\band\b|\bwith\b/).pop() ?? "";
    const far = /\b(?:distant|far|faint|quiet|soft|light|gentle|little|low)\b/.test(near) && !(id === "noise"), hard = /\b(?:heavy|loud|hard|strong|big|pouring)\b/.test(near);
    layers[id] = layer({ level: far ? 0.32 : hard ? 0.85 : 0.6, ...(far ? { tone: 0.55 } : {}) });
  }
  return tidyMix({ name: s[0].toUpperCase() + s.slice(1), shade, layers });
}

export type SoundAsk = { do: "play"; mix: Mix } | { do: "stop" } | { do: "sleep"; minutes: number };
/** "Play brown noise", "stop the rain", "sound off in 30 minutes". Null for anything else, songs included. */
export function readSound(text: string): SoundAsk | null {
  const s = text.toLowerCase().replace(/[.!]+$/, "").replace(/\s+/g, " ").trim(); let m: RegExpMatchArray | null;
  const it = "(?:the |my )?(?:sounds?|noise|ambien(?:t|ce)|rain|sea|fire|wind)(?: noise)?";
  m = s.match(new RegExp(`^(?:(?:turn |switch )?${it} off|(?:turn|switch) off ${it}|stop ${it}|sleep timer(?: for)?|sleep) in? ?(\\d{1,3}) ?(?:m|mins?|minutes?)?$`)) ?? s.match(/^sleep timer (?:for )?(\d{1,3}) ?(?:m|mins?|minutes?)?$/);
  if (m) { const n = Number(m[1]); return n > 0 && n <= 600 ? { do: "sleep", minutes: n } : null; }
  if (new RegExp(`^(?:stop|pause|quiet|mute|turn off|switch off) ${it}$|^${it} off$`).test(s)) return { do: "stop" };
  m = s.match(/^(?:play|put on|start)(?: me)?(?: some| the| a)? (.+?)(?: sounds?)?$/);
  if (m) {
    // "Play Purple Rain by Prince" is a song. Every word has to belong to a sound or to how it is.
    const rest = m[1].replace(/\bnoises?\b/g, "noise"), left = HEARD.reduce((a, [, r]) => a.replace(new RegExp(r.source, "g"), " "), rest).replace(/\b(?:light|dark|deep|soft|heavy|gentle|quiet|loud|distant|far|faint|strong|big|hard|and|with|a|the|some|little|of|on|in|at|night|roof|off|ambient|sounds?|by|pouring|low|bright)\b/g, " ").replace(/[\s,+&]+/g, "");
    const named = READY.find((x) => x.name.toLowerCase() === rest), got = named ? structuredClone(named) : left ? null : mixFromWords(rest);
    return got ? { do: "play", mix: got } : null;
  }
  const bare = s.match(/^(?:(?:light|dark|deep) )?(?:brown|white|pink) noise$|^(?:light|dark) noise$/);
  return bare ? { do: "play", mix: mixFromWords(s)! } : null;
}
export const sayMix = (m: Mix): string => LAYERS.filter((id) => m.layers[id] && m.layers[id]!.level > 0).map((id) => (id === "noise" ? `${shadeName(m.shade).toLowerCase()} noise` : NAMES[id].toLowerCase())).join(", ") || "nothing on";
