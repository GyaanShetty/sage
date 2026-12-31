/**
 * What a hand is doing, from the 21 points the tracker finds on it.
 *
 * No camera and no page here, so all of it can be tested. Points arrive with
 * x and y as shares of the picture. Everything is measured against the size of
 * the palm, so a hand across the room reads the same as one near the lens.
 */
export interface Pt { x: number; y: number; z: number }
export type Side = "Left" | "Right";
export interface Hand {
  side: Side; pts: Pt[];
  /** Low on the index finger. It hardly moves when the fingers close, so it is what steers the cursor. */
  aim: { x: number; y: number };
  /** Between the thumb and index tips, where something held would be. */
  grip: { x: number; y: number };
  /** 0 with the fingers apart, 1 when they meet. */
  close: number; pinch: boolean;
  /** Palm length as a share of the picture's height. Bigger is nearer. */
  size: number;
  fingers: [thumb: boolean, index: boolean, middle: boolean, ring: boolean, pinky: boolean];
  /** Only the index finger out. */
  point: boolean; fist: boolean; /** Thumb and little finger out. */ shaka: boolean; /** Thumb and index in a ring, the rest out. */ ok: boolean;
}

/** Meets at one figure and lets go at a wider one, so a pinch doesn't flicker on the line between them. */
export const MEET = 0.3, PART = 0.46;

export function shapeOf(pts: Pt[], aspect: number): Omit<Hand, "side" | "aim" | "grip" | "pinch" | "pts"> & { gap: number; reach: number } {
  const d = (a: number, b: number) => Math.hypot((pts[a].x - pts[b].x) * aspect, pts[a].y - pts[b].y, (pts[a].z - pts[b].z) * aspect);
  // The palm seen edge-on looks short one way and not the other.
  const size = Math.max(d(0, 9), d(5, 17) * 1.25, 1e-4), gap = d(4, 8) / size, reach = d(8, 0) / size;
  const out = (tip: number, mid: number) => d(tip, 0) > d(mid, 0) * 1.08;
  const fingers: Hand["fingers"] = [d(4, 17) > d(2, 17) * 1.12, out(8, 6), out(12, 10), out(16, 14), out(20, 18)], [thumb, index, middle, ring, pinky] = fingers;
  return {
    size, gap, reach, fingers, close: Math.min(1, Math.max(0, (0.9 - gap) / (0.9 - MEET))),
    point: index && !middle && !ring && !pinky, fist: !index && !middle && !ring && !pinky && d(12, 0) < size * 1.25,
    shaka: thumb && pinky && !index && !middle && !ring, ok: gap < PART && middle && ring && pinky,
  };
}

/** The 1-euro filter: steady when the hand is still, quick when it moves. */
export class Steady {
  private v: number | null = null; private dv = 0; private at = 0;
  constructor(private calm = 1.1, private quick = 7) {}
  next(x: number, now: number): number {
    if (this.v === null || now - this.at > 400) { this.v = x; this.dv = 0; this.at = now; return x; }
    const dt = Math.max(1, now - this.at) / 1000, a = (hz: number) => 1 / (1 + 1 / (2 * Math.PI * hz * dt));
    this.at = now;
    this.dv += (((x - this.v) / dt) - this.dv) * a(1);
    return (this.v += (x - this.v) * a(this.calm + this.quick * Math.abs(this.dv)));
  }
}

/** Keeps what one frame can't know: which hand is which, and whether a pinch had begun. */
export class Reader {
  private was: Record<Side, { pinch: boolean; seen: number; f: Steady[] }> = { Left: this.fresh(), Right: this.fresh() };
  private fresh() { return { pinch: false, seen: 0, f: [0, 1, 2, 3].map(() => new Steady()) }; }
  read(found: { pts: Pt[]; side: Side }[], aspect: number, now: number, mirror: boolean): Hand[] {
    const taken = new Set<Side>();
    return found.filter((h) => h.pts.length === 21).slice(0, 2).flatMap((h) => {
      // Two hands are sometimes both called the right one.
      const side: Side = taken.has(h.side) ? (h.side === "Left" ? "Right" : "Left") : h.side; taken.add(side);
      const pts = mirror ? h.pts.map((p) => ({ ...p, x: 1 - p.x })) : h.pts, s = shapeOf(pts, aspect);
      // Somebody at the back of the room is not steering this.
      if (s.size < 0.055) return [];
      if (now - this.was[side].seen > 400) this.was[side] = this.fresh();
      const w = this.was[side]; w.seen = now;
      // In a fist the thumb also lies on the index finger, but the tip is down in the palm.
      w.pinch = w.pinch ? s.gap < PART : s.gap < MEET && s.reach > 1.1 && !s.fist;
      const put = (x: number, y: number, i: number) => ({ x: w.f[i].next(x, now), y: w.f[i + 1].next(y, now) });
      return [{ side, pts, size: s.size, close: s.close, pinch: w.pinch, fingers: s.fingers, point: s.point, fist: s.fist && !w.pinch, shaka: s.shaka, ok: s.ok,
        aim: put((pts[5].x + pts[6].x) / 2, (pts[5].y + pts[6].y) / 2, 0), grip: put((pts[4].x + pts[8].x) / 2, (pts[4].y + pts[8].y) / 2, 2) }];
    });
  }
}

export type Move = { did: "none" | "down" | "held" | "drag" | "tap" | "drop"; /** Where the press began. */ from: { x: number; y: number }; dx: number; dy: number };
/** Closing the fingers nudges the hand, so a press lands where it was aimed a moment before. */
export const BEFORE_MS = 90;
/**
 * Tells a press from a drag, the way a touchscreen does: nothing is pressed
 * until the fingers part, and moving first makes it a drag.
 */
export class Press {
  private trail: { x: number; y: number; at: number }[] = []; private from: { x: number; y: number } | null = null; private last = { x: 0, y: 0 }; private moving = false;
  constructor(private slop: number) {}
  get down() { return !!this.from; }
  step(p: { x: number; y: number } | null, down: boolean, now: number): Move {
    const none = { x: 0, y: 0 };
    if (!p) { const from = this.from, was = this.moving; this.from = null; this.moving = false; this.trail = []; return { did: from && was ? "drop" : "none", from: from ?? none, dx: 0, dy: 0 }; }
    if (!down) {
      this.trail = [...this.trail.filter((t) => now - t.at < 250), { ...p, at: now }];
      if (!this.from) return { did: "none", from: none, dx: 0, dy: 0 };
      const from = this.from, did = this.moving ? "drop" : "tap"; this.from = null; this.moving = false;
      return { did, from, dx: 0, dy: 0 };
    }
    if (!this.from) {
      const aimed = [...this.trail].reverse().find((t) => now - t.at >= BEFORE_MS) ?? this.trail[0] ?? p;
      this.from = { x: aimed.x, y: aimed.y }; this.last = { ...p }; this.moving = false;
      return { did: "down", from: this.from, dx: 0, dy: 0 };
    }
    if (!this.moving && Math.hypot(p.x - this.last.x, p.y - this.last.y) < this.slop) return { did: "held", from: this.from, dx: 0, dy: 0 };
    const dx = this.moving ? p.x - this.last.x : 0, dy = this.moving ? p.y - this.last.y : 0;
    this.moving = true; this.last = { ...p };
    return { did: "drag", from: this.from, dx, dy };
  }
}

/** The lines between the points, for drawing a hand. */
export const BONES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
