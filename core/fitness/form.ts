/**
 * Counting reps and looking at how they were done, from the 33 points a pose
 * tracker finds on a body.
 *
 * No camera and no page here, so all of it can be tested. One camera sees a
 * flat picture: angles are right to within ten degrees or so when you stand
 * side-on, which is why every line below leaves room, and why anything a side
 * view can't show (a rounded back, knees caving in) is said to be unseen and
 * not passed as fine.
 */
export interface Mark { x: number; y: number; visibility?: number }
export interface Spot { x: number; y: number; v: number }
export type Joint = "ear" | "shoulder" | "elbow" | "wrist" | "hip" | "knee" | "ankle" | "heel" | "toe";
const AT: Record<Joint, [left: number, right: number]> = { ear: [7, 8], shoulder: [11, 12], elbow: [13, 14], wrist: [15, 16], hip: [23, 24], knee: [25, 26], ankle: [27, 28], heel: [29, 30], toe: [31, 32] };
const JOINTS = Object.keys(AT) as Joint[];
export const BONES: [Joint, Joint][] = [["ear", "shoulder"], ["shoulder", "elbow"], ["elbow", "wrist"], ["shoulder", "hip"], ["hip", "knee"], ["knee", "ankle"], ["ankle", "heel"], ["heel", "toe"]];
export type Stick = Record<Joint, Spot>;

/** One side of a body, and the angles it makes, in degrees. */
export interface Body {
  at: Stick; knee: number; hip: number; elbow: number;
  /** The trunk off upright. Forwards is more than nothing, backwards is less. */ lean: number;
  /** The shin off upright. */ shin: number;
  /** How far the thigh still is from level. Below nothing, the hip is under the knee. */ thigh: number;
  /** Shoulder, hip and knee against a straight line. Sagging is more than nothing, piking is less. */ line: number;
  /** The upper arm away from the trunk. */ arm: number;
  /** The shoulder above the elbow, in trunk lengths. */ rise: number;
  /** The heel against the toes, in trunk lengths. */ heel: number;
  /** How square to the camera: 0 is side-on. */ square: number; trunk: number;
}
const deg = (r: number) => (r * 180) / Math.PI;
function bend(a: Spot, b: Spot, c: Spot): number {
  const x = Math.abs(deg(Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x))) % 360;
  return x > 180 ? 360 - x : x;
}

/** Points come as shares of the picture. `aspect` is its width over its height, so a degree is a degree. */
export function stickOf(pts: Mark[], aspect: number, side: 0 | 1): Stick {
  return Object.fromEntries(JOINTS.map((j) => { const p = pts[AT[j][side]]; return [j, { x: p.x * aspect, y: p.y, v: p.visibility ?? 1 }]; })) as Stick;
}
export function bodyOf(s: Stick, other?: Stick): Body {
  const up = (a: Spot, b: Spot) => deg(Math.atan2(b.x - a.x, a.y - b.y)), trunk = Math.max(0.01, Math.hypot(s.shoulder.x - s.hip.x, s.shoulder.y - s.hip.y));
  // Which way they face: where the toes point, or the knee if the feet can't be seen.
  const way = s.toe.v > 0.4 && Math.abs(s.toe.x - s.heel.x) > trunk * 0.08 ? Math.sign(s.toe.x - s.heel.x) : Math.sign(s.knee.x - s.hip.x) || 1;
  const along = { x: s.knee.x - s.shoulder.x, y: s.knee.y - s.shoulder.y }, off = along.x === 0 ? 0 : s.hip.y - (s.shoulder.y + (along.y * (s.hip.x - s.shoulder.x)) / along.x), straight = 180 - bend(s.shoulder, s.hip, s.knee);
  return {
    at: s, knee: bend(s.hip, s.knee, s.ankle), hip: bend(s.shoulder, s.hip, s.knee), elbow: bend(s.shoulder, s.elbow, s.wrist),
    lean: up(s.hip, s.shoulder) * way, shin: up(s.ankle, s.knee) * way, thigh: deg(Math.atan2(s.knee.y - s.hip.y, Math.abs(s.knee.x - s.hip.x))),
    line: off >= 0 ? straight : -straight, arm: bend(s.hip, s.shoulder, s.elbow), rise: (s.elbow.y - s.shoulder.y) / trunk, heel: (s.toe.y - s.heel.y) / trunk,
    square: other ? Math.abs(s.shoulder.x - other.shoulder.x) / trunk : 0, trunk,
  };
}

type Gauge = "knee" | "hip" | "elbow" | "lean" | "shin" | "line" | "arm" | "heel";
const GAUGES: Gauge[] = ["knee", "hip", "elbow", "lean", "shin", "line", "arm", "heel"];
type Span = Record<Gauge, [low: number, high: number]>;
export interface Rep { n: number; /** The body at the far end of the rep. */ end: Body; /** The gauge there. */ far: number; /** The straightest it got before this rep. */ near: number; span: Span; downMs: number; upMs: number; /** The heel where it stood. */ flat: number }
interface Check { id: string; /** Said while you train. */ cue: string; what: string; fix: string; hit: (r: Rep) => boolean }

export type MoveId = "squat" | "push" | "curl" | "press" | "hinge" | "plank";
export interface FormMove {
  id: MoveId; name: string; /** What it can go into the log as. */ lifts: string[]; secs?: true;
  needs: Joint[]; /** What stays put through a rep. If it travels, that was walking. */ anchor: Joint;
  /** Big at the start of a rep and small at the far end. */ read: (b: Body) => number;
  /** In position at all. */ ready: (b: Body) => boolean;
  rest: number; enter: number; full: number; checks: Check[];
  stand: string; unseen: string;
}
const reach = (s: Span, g: Gauge) => s[g][1] - s[g][0];

export const FORM: FormMove[] = [
  {
    id: "squat", name: "Squat", lifts: ["Squat", "Goblet squat", "Front squat", "Paused squat", "Box squat"], needs: ["shoulder", "hip", "knee", "ankle"], anchor: "ankle",
    read: (b) => b.knee, ready: (b) => b.lean < 75, rest: 152, enter: 128, full: 85,
    checks: [
      { id: "short", cue: "Lower", what: "Stopped above level", fix: "Sit down until the crease of your hip is as low as your knee. If your heels come up first, raise them on a plate.", hit: (r) => r.end.thigh > 16 },
      { id: "lean", cue: "Chest up", what: "Chest tipped well forward", fix: "Push your back into the bar and let your knees travel forward, so your hips and chest rise together.", hit: (r) => r.end.lean - r.end.shin > 34 },
      { id: "heel", cue: "Heels down", what: "Heels came up", fix: "Keep the whole foot pressed down. A heel raise or a slightly wider stance buys room at the ankle.", hit: (r) => r.span.heel[1] - r.flat > 0.13 },
      { id: "drop", cue: "Slower down", what: "Dropped fast", fix: "Take about two seconds on the way down.", hit: (r) => r.downMs < 650 },
    ],
    stand: "Side-on, whole body in the picture. Stand the phone at about hip height, three steps away.", unseen: "From the side it can't see knees caving in, or your back rounding.",
  },
  {
    id: "push", name: "Push-up", lifts: ["Push-up", "Decline push-up", "Diamond triceps push-up"], needs: ["shoulder", "elbow", "wrist", "hip", "knee"], anchor: "wrist",
    read: (b) => b.elbow, ready: (b) => Math.abs(b.lean) > 48, rest: 145, enter: 122, full: 80,
    checks: [
      { id: "short", cue: "Lower", what: "Stopped halfway down", fix: "Lower until your shoulders are level with your elbows. Put your hands on a bench if that's too hard for now.", hit: (r) => r.far > 104 && r.end.rise > 0.14 },
      { id: "sag", cue: "Hips up", what: "Hips sagged", fix: "Squeeze your glutes and pull your ribs down, so you move as one board.", hit: (r) => r.span.line[1] > 24 },
      { id: "pike", cue: "Hips down", what: "Hips stuck up", fix: "Bring your hips down in line with your shoulders and heels.", hit: (r) => r.span.line[0] < -30 },
      { id: "lock", cue: "Push to the top", what: "Didn't finish at the top", fix: "Push until your arms are straight before you lower again.", hit: (r) => r.near < 152 },
    ],
    stand: "Side-on, with the phone on the floor a step or two away and your whole body in the picture.", unseen: "From the side it can't see how wide your elbows flare.",
  },
  {
    id: "curl", name: "Biceps curl", lifts: ["Barbell curl", "Hammer curl", "Incline dumbbell curl"], needs: ["shoulder", "elbow", "wrist", "hip"], anchor: "hip",
    read: (b) => b.elbow, ready: (b) => Math.abs(b.lean) < 40, rest: 138, enter: 100, full: 45,
    checks: [
      { id: "swing", cue: "Stop swinging", what: "Swung your body", fix: "Stand against a wall, or take some weight off.", hit: (r) => reach(r.span, "lean") > 16 },
      { id: "drift", cue: "Elbows back", what: "Elbows drifted forward", fix: "Pin your elbows to your sides, so the biceps does the lifting and not the shoulder.", hit: (r) => r.span.arm[1] > 42 },
      { id: "short", cue: "All the way up", what: "Stopped short of the top", fix: "Curl until your forearm is almost touching your upper arm.", hit: (r) => r.far > 72 },
      { id: "lock", cue: "Straighten your arm", what: "Didn't straighten at the bottom", fix: "Let your arm go nearly straight between reps.", hit: (r) => r.near < 148 },
    ],
    stand: "Side-on from the knees up, working arm nearest the phone.", unseen: "It only watches the arm nearest the phone.",
  },
  {
    id: "press", name: "Overhead press", lifts: ["Overhead press", "Dumbbell shoulder press"], needs: ["shoulder", "elbow", "wrist", "hip"], anchor: "hip",
    // A straight arm hanging down isn't a locked-out press.
    read: (b) => (b.at.wrist.y > b.at.elbow.y ? 110 : 180 - b.elbow), ready: (b) => Math.abs(b.lean) < 40, rest: 72, enter: 50, full: 8,
    checks: [
      { id: "short", cue: "Lock it out", what: "Didn't lock out", fix: "Finish with your arms straight and the weight over the middle of your feet.", hit: (r) => r.far > 24 },
      { id: "back", cue: "Ribs down", what: "Leaned back", fix: "Squeeze your glutes and keep your ribs down. If you still lean, the weight is too heavy.", hit: (r) => r.span.lean[0] < -14 },
      { id: "dip", cue: "Legs still", what: "Pushed with your legs", fix: "Keep your knees straight, or call it a push press.", hit: (r) => r.end.at.knee.v > 0.6 && r.end.at.ankle.v > 0.6 && r.span.knee[0] < 150 },
    ],
    stand: "Side-on, with room above your head for your hands.", unseen: "From the side it can't see one arm going up ahead of the other.",
  },
  {
    id: "hinge", name: "Hinge", lifts: ["Romanian deadlift", "Dumbbell Romanian deadlift", "Deadlift", "Dumbbell deadlift"], needs: ["shoulder", "hip", "knee", "ankle"], anchor: "ankle",
    read: (b) => b.hip, ready: () => true, rest: 156, enter: 132, full: 90,
    checks: [
      { id: "squat", cue: "Hips back", what: "Turned into a squat", fix: "Push your hips back with your knees only a little bent, and keep the weight close to your legs.", hit: (r) => r.end.knee < 122 && r.end.lean < 50 },
      { id: "short", cue: "Further", what: "Stopped early", fix: "Go until you feel a stretch behind your thighs, with a flat back.", hit: (r) => r.far > 118 },
      { id: "lock", cue: "Stand tall", what: "Didn't stand all the way up", fix: "Finish with your hips through and your glutes squeezed.", hit: (r) => r.near < 164 },
      { id: "drop", cue: "Slower down", what: "Dropped fast", fix: "Take about two seconds on the way down.", hit: (r) => r.downMs < 650 },
    ],
    stand: "Side-on, whole body in the picture, phone at hip height.", unseen: "It can't see your back rounding. There are no points between your shoulder and your hip, so film it and look yourself.",
  },
  {
    id: "plank", name: "Plank", lifts: ["Plank"], secs: true, needs: ["shoulder", "hip", "knee"], anchor: "hip",
    read: (b) => 180 - Math.abs(b.line), ready: (b) => Math.abs(b.lean) > 60 && Math.abs(b.line) < 55, rest: 0, enter: 0, full: 0, checks: [],
    stand: "Side-on, with the phone on the floor and your whole body in the picture.", unseen: "It times you while you're in position, and stops when you drop.",
  },
];
export const formMove = (id: string | null): FormMove | undefined => FORM.find((m) => m.id === id);
/** The one that goes with a lift from the log. */
export const formFor = (lift: string): FormMove | undefined => FORM.find((m) => m.lifts.some((l) => l.toLowerCase() === lift.trim().toLowerCase()));

export interface Now { body: Body | null; /** Why it can't count yet. */ hint: string; reps: Rep[]; /** 0 at the start of a rep, 1 at the far end. */ deep: number; held: number; cue: string; /** In position. */ on: boolean }
const NAMES: Partial<Record<Joint, string>> = { wrist: "hands", elbow: "elbows", shoulder: "shoulders", hip: "hips", knee: "knees", ankle: "feet" };
const SEEN = 0.45, LOST_MS = 900, LONG_MS = 14_000, SHORT_MS = 450;

/** Watches one set. Feed it every picture, in order. */
export class Watcher {
  private was: Stick[] | null = null; private last = 0; private side: 0 | 1 = 0; private seen = -1e9;
  private near = 0; private flat: number | null = null; private left = 0; private going: { from: number; bottom: number; low: number; end: Body; span: Span; feet: Spot; near: number } | null = null;
  private shown: Now | null = null; private sag = 0; private pike = 0;
  reps: Rep[] = []; held = 0; cue = "";
  constructor(readonly move: FormMove) {}

  push(pts: Mark[] | null | undefined, aspect: number, now: number): Now {
    const n = this.look(pts, aspect, now);
    // A picture or two it can't read is not you walking off, so what was showing stays up.
    if (!n.on && this.shown?.on && now >= this.seen && now - this.seen < LOST_MS && this.seen !== now) return this.shown;
    return (this.shown = n);
  }
  private look(pts: Mark[] | null | undefined, aspect: number, now: number): Now {
    const gap = now - this.last, m = this.move, tell = (hint: string, body: Body | null = null, on = false): Now => ({ body, hint, reps: this.reps, deep: 0, held: this.held, cue: this.cue, on });
    if (!pts || pts.length < 33) { if (now - this.seen > LOST_MS) { this.going = null; this.was = null; } return tell("Step into the picture"); }
    const raw = [stickOf(pts, aspect, 0), stickOf(pts, aspect, 1)], sure = raw.map((s) => m.needs.reduce((a, j) => a + s[j].v, 0) / m.needs.length);
    // The near side is the one it is surer of. It isn't swapped in the middle of a rep.
    if (!this.going && sure[1 - this.side] > sure[this.side] + (this.was ? 0.12 : 0)) this.side = (1 - this.side) as 0 | 1;
    const k = this.was && gap < 400 ? 1 - Math.exp(-Math.max(1, gap) / 55) : 1, was = this.was;
    const soft = raw.map((s, i) => Object.fromEntries(JOINTS.map((j) => [j, was ? { x: was[i][j].x + (s[j].x - was[i][j].x) * k, y: was[i][j].y + (s[j].y - was[i][j].y) * k, v: s[j].v } : s[j]])) as Stick);
    this.was = soft; this.last = now;
    const s = soft[this.side], gone = m.needs.filter((j) => s[j].v < SEEN || s[j].y < -0.03 || s[j].y > 1.03), b = bodyOf(s, soft[1 - this.side]);
    if (gone.length) { if (now - this.seen > LOST_MS) this.going = null; return tell(`Can't see your ${gone.map((j) => NAMES[j]).join(" or ")}. Step back a little`, b); }
    this.seen = now;
    if (!m.ready(b)) { this.going = null; return tell(m.id === "push" || m.id === "plank" ? "Get down into position" : "Stand up straight to start", b); }
    if (Math.abs(b.lean) < 45 && b.square > 0.62) { if (!this.going) return tell("Turn side-on to the camera", b); }
    if (m.secs) {
      const ok = Math.abs(b.line) < 22; if (ok && gap < 1000) this.held += gap;
      if (b.line >= 22) this.sag += gap < 1000 ? gap : 0; else if (b.line <= -22) this.pike += gap < 1000 ? gap : 0;
      this.cue = ok ? "" : b.line > 0 ? "Hips up" : "Hips down";
      return { ...tell("", b, true), deep: Math.max(0, 1 - Math.abs(b.line) / 40) };
    }
    const v = m.read(b), deep = Math.max(0, Math.min(1, (m.rest - v) / (m.rest - m.full)));
    if (!this.going) {
      if (v >= m.rest) { this.near = Math.max(this.near, v); this.left = now; this.flat = this.flat === null ? b.heel : this.flat + (b.heel - this.flat) * 0.1; }
      // It has to have been seen standing ready first, or getting into place counts as a rep.
      else if (v < m.enter && this.near) this.going = { from: this.left, bottom: now, low: v, end: b, span: spanOf(b), feet: s[m.anchor], near: this.near };
    } else {
      const g = this.going; for (const x of GAUGES) g.span[x] = [Math.min(g.span[x][0], b[x]), Math.max(g.span[x][1], b[x])];
      if (v < g.low) { g.low = v; g.end = b; g.bottom = now; }
      const moved = Math.hypot(s[m.anchor].x - g.feet.x, s[m.anchor].y - g.feet.y) / b.trunk;
      if (moved > 0.35 || now - g.from > LONG_MS) { this.going = null; this.near = 0; }
      else if (v >= m.rest) {
        this.going = null; this.near = v; this.left = now;
        if (now - g.from >= SHORT_MS) {
          const rep: Rep = { n: this.reps.length + 1, end: g.end, far: g.low, near: g.near, span: g.span, downMs: g.bottom - g.from, upMs: now - g.bottom, flat: this.flat ?? g.end.heel };
          this.reps = [...this.reps, rep]; this.cue = m.checks.find((c) => c.hit(rep))?.cue ?? "";
        }
      }
    }
    return { body: b, hint: "", reps: this.reps, deep, held: this.held, cue: this.cue, on: true };
  }
  /** Seconds out of line in a hold. */
  get off(): { sag: number; pike: number } { return { sag: Math.round(this.sag / 1000), pike: Math.round(this.pike / 1000) }; }
}
const spanOf = (b: Body): Span => Object.fromEntries(GAUGES.map((g) => [g, [b[g], b[g]]])) as Span;

export interface Note { id: string; what: string; fix: string; reps: number[] }
export interface Review { notes: Note[]; clean: number; /** Average seconds down and up. */ down: number | null; up: number | null; /** How much slower the last rep came up than the quickest early one, as a share. */ slower: number | null }
const mean = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : null), tenth = (n: number | null) => (n === null ? null : Math.round(n / 100) / 10);

/** What the set looked like, worst habit first. */
export function reviewOf(m: FormMove, reps: Rep[]): Review {
  const notes = m.checks.map((c): Note => ({ id: c.id, what: c.what, fix: c.fix, reps: reps.filter(c.hit).map((r) => r.n) })).filter((n) => n.reps.length).sort((a, b) => b.reps.length - a.reps.length), bad = new Set(notes.flatMap((n) => n.reps));
  const quick = Math.min(...reps.slice(0, 3).map((r) => r.upMs)), end = reps.at(-1)?.upMs ?? 0;
  // In a press and a curl the lifting is the first half of the rep.
  const first = m.id === "press" || m.id === "curl", lift = (r: Rep) => (first ? r.downMs : r.upMs), low = (r: Rep) => (first ? r.upMs : r.downMs), fast = first ? Math.min(...reps.slice(0, 3).map(lift)) : quick, fin = first ? (reps.length ? lift(reps.at(-1)!) : 0) : end;
  return { notes, clean: reps.length - bad.size, down: tenth(mean(reps.map(low))), up: tenth(mean(reps.map(lift))), slower: reps.length >= 5 && fast > 0 ? Math.max(0, fin / fast - 1) : null };
}
/** "Reps 2, 3 and 7" */
export function sayReps(n: number[], of: number): string {
  if (n.length === of && of > 1) return "Every rep";
  const s = n.map(String); return `${n.length === 1 ? "Rep" : "Reps"} ${s.length > 1 ? `${s.slice(0, -1).join(", ")} and ${s.at(-1)}` : s[0]}`;
}
