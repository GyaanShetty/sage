/** Whisper hears at this rate, and no more than half a minute at once. */
export const RATE = 16_000;
const FRAME = RATE / 50, LEAST = 10 * RATE, MOST = 28 * RATE;

/** Any rate down to Whisper's, a block at a time, by averaging what falls in each sample. */
export class Slower {
  private at = 0; private sum = 0; private n = 0;
  constructor(private from: number) {}
  push(block: Float32Array): Float32Array {
    if (this.from === RATE) return block;
    const step = this.from / RATE, out: number[] = [];
    for (const v of block) { this.sum += v; this.n++; this.at++; if (this.at >= step) { out.push(this.sum / this.n); this.at -= step; this.sum = 0; this.n = 0; } }
    return Float32Array.from(out);
  }
}

export interface Piece { /** Seconds from the start. */ at: number; pcm: Float32Array }
const loud = (a: Float32Array, from: number): number => { let s = 0; for (let i = from; i < from + FRAME; i++) s += a[i] * a[i]; return Math.sqrt(s / FRAME); };

/**
 * Cuts a talk where the speaker draws breath, so no word is split between two
 * pieces. Silence is let go: Whisper makes words up when it is given nothing.
 */
export class Cutter {
  private buf = new Float32Array(MOST + RATE * 4); private n = 0; private done = 0; private floor = 0.01;
  push(block: Float32Array): Piece[] {
    const out: Piece[] = [];
    for (let i = 0; i < block.length;) {
      const take = Math.min(block.length - i, MOST - this.n); this.buf.set(block.subarray(i, i + take), this.n); this.n += take; i += take;
      if (this.n >= LEAST) { const cut = this.breath(this.n >= MOST); if (cut) { const p = this.take(cut); if (p) out.push(p); } }
    }
    return out;
  }
  /** What is left at the end. */
  rest(): Piece | null { return this.n > RATE / 4 ? this.take(this.n) : null; }

  /** The end of the last third of a second of quiet, or at the very last the quietest moment of the final ten seconds. */
  private breath(must: boolean): number | null {
    const from = Math.max(0, this.n - (must ? 10 : 1.5) * RATE), levels: number[] = [];
    for (let i = from; i + FRAME <= this.n; i += FRAME) levels.push(loud(this.buf, i));
    const w = must ? 5 : 16; let best = Infinity, at = 0;
    for (let i = 0; i + w <= levels.length; i++) { const v = Math.max(...levels.slice(i, i + w)); if (v <= best) { best = v; at = i; } }
    if (!must && best > this.floor) return null;
    return Math.round(from + (at + w / 2) * FRAME);
  }
  private take(cut: number): Piece | null {
    const pcm = this.buf.slice(0, cut), at = this.done / RATE; this.buf.copyWithin(0, cut, this.n); this.n -= cut; this.done += cut;
    const levels: number[] = []; for (let i = 0; i + FRAME <= pcm.length; i += FRAME) levels.push(loud(pcm, i));
    const order = [...levels].sort((a, b) => a - b), quiet = order[Math.floor(order.length * 0.1)] ?? 0, peak = order[Math.floor(order.length * 0.95)] ?? 0;
    // A room has its own hum. Quiet is a little above that, and well under the voice.
    this.floor = Math.min(0.05, Math.max(0.004, Math.min(quiet * 1.8, peak * 0.4), peak * 0.08));
    return levels.filter((v) => v > Math.max(0.006, Math.min(quiet * 1.5, peak * 0.5))).length >= 12 ? { at, pcm } : null;
  }
}

/** What Whisper writes when it heard nothing, or got stuck on a word. Null is worth throwing away. */
export function tidy(raw: string): string | null {
  const t = raw.replace(/\[[^\]]*\]|\([^)]*\)|♪/g, " ").replace(/\s+/g, " ").trim();
  if (!/\p{L}|\p{N}/u.test(t)) return null;
  if (/^(?:thank you(?: (?:so|very) much)?(?: for watching)?|thanks for watching|please subscribe|bye|you|\.)[.! ]*$/i.test(t)) return null;
  // The same few words over and over are one.
  return t.replace(/(\b[^.?!]{2,60}?[.,?!]?)(?:\s+\1){3,}/giu, "$1");
}

export interface Line { at: number; text: string }
export const clock = (s: number): string => { const t = Math.max(0, Math.floor(s)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60; return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(t % 60).padStart(2, "0")}`; };
/** The talk as a note has it: a paragraph for each two minutes or so. */
export function spoken(lines: Line[]): string {
  const out: string[] = []; let from = -Infinity;
  for (const l of lines) { const text = l.text.replace(/^([#>\-+*]|\d+[.)])/, "\\$1"); if (l.at - from >= 120) { from = l.at; out.push(`**${clock(l.at)}** ${text}`); } else out[out.length - 1] += ` ${text}`; }
  return out.join("\n\n");
}
