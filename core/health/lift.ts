/**
 * Lifting, read from what you type between sets.
 *
 * No database here, so the page can show the set on the figure before the
 * server has heard about it.
 */
/** Warm-up, drop set, or taken to failure. Nothing at all is an ordinary set. */
export type SetKind = "w" | "d" | "f";
export interface SetLog { lift: string; kg: number; reps: number; at: string; kind?: SetKind; /** `reps` is seconds held. */ secs?: true; /** The muscle, for a lift the names below don't know. */ on?: Muscle }
export interface Exercise { name: string; sets: number; topSetKg: number | null; on?: Muscle }
export interface Session {
  id: string; day: string; title: string; minutes: number; source: "manual" | "hevy";
  exercises: Exercise[]; log?: SetLog[]; note?: string; /** What you called it, when that wasn't worked out. */ name?: string; start?: string;
}

/** The parts of the figure that can light up. */
export type Muscle =
  | "chest" | "obliques" | "abs" | "biceps" | "triceps" | "neck" | "trapezius" | "deltoids" | "adductors" | "quadriceps"
  | "tibialis" | "calves" | "forearm" | "upper-back" | "lower-back" | "hamstring" | "gluteal";

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: "chest", obliques: "obliques", abs: "abs", biceps: "biceps", triceps: "triceps", neck: "neck", trapezius: "traps", deltoids: "shoulders",
  adductors: "inner thigh", quadriceps: "quads", tibialis: "shins", calves: "calves", forearm: "forearms", "upper-back": "upper back",
  "lower-back": "lower back", hamstring: "hamstrings", gluteal: "glutes",
};

/** First match wins, so the particular ones stand above the general. */
const RULES: [RegExp, Muscle[], Muscle[]][] = [
  [/tricep.*kick|kick.*tricep/, ["triceps"], []],
  [/neck (curl|extension|raise)/, ["neck"], ["trapezius"]],
  [/copenhagen/, ["adductors"], ["obliques"]],
  [/dead ?hang/, ["forearm"], ["upper-back"]],
  [/oblique|suitcase/, ["obliques"], ["abs"]],
  [/chin.?up/, ["upper-back", "biceps"], ["forearm"]],
  [/romanian|\brdl\b|stiff.?leg|good ?morning|hamstring|leg curl|nordic|lying curl|seated leg curl/, ["hamstring"], ["gluteal", "lower-back"]],
  [/sumo squat/, ["quadriceps", "adductors"], ["gluteal"]],
  [/deadlift|\bdl\b|rack pull/, ["lower-back", "gluteal", "hamstring"], ["trapezius", "forearm", "quadriceps"]],
  [/hip thrust|glute|abduct|kickback|bridge/, ["gluteal"], ["hamstring"]],
  [/adduct/, ["adductors"], []],
  [/leg press|squat|lunge|step.?up|hack|leg extension|pistol|wall sit|sled/, ["quadriceps"], ["gluteal", "adductors"]],
  [/tibialis|shin/, ["tibialis"], []],
  [/calf|calves/, ["calves"], []],
  [/leg raise|knee raise|crunch|sit.?up|hollow|ab wheel|ab roll|\babs?\b|toes to bar|dead bug/, ["abs"], ["obliques"]],
  [/twist|oblique|wood ?chop|side bend|side plank/, ["obliques"], ["abs"]],
  [/plank|mountain climb/, ["abs"], ["obliques", "deltoids"]],
  [/back extension|hyperextension|superman/, ["lower-back"], ["gluteal"]],
  [/reverse fly|reverse flye|rear delt|face pull/, ["deltoids"], ["upper-back", "trapezius"]],
  [/shrug/, ["trapezius"], ["forearm"]],
  [/wrist|forearm|farmer|gripper|grip strength|plate pinch/, ["forearm"], ["trapezius"]],
  [/tricep|skull|push.?down|close.?grip/, ["triceps"], ["chest"]],
  [/\bdips?\b/, ["triceps", "chest"], ["deltoids"]],
  [/upright row|lateral raise|side raise|front raise|overhead|shoulder|military|\bohp\b|arnold|delt|push press/, ["deltoids"], ["triceps", "trapezius"]],
  [/bench|chest|\bpec|\bfly|flye|push.?up|press.?up|incline press|decline press/, ["chest"], ["triceps", "deltoids"]],
  [/pull.?up|chin.?up|pull.?down|\blats?\b|\brows?\b|rowing|pull.?over/, ["upper-back"], ["biceps", "forearm"]],
  [/curl|bicep/, ["biceps"], ["forearm"]],
  [/neck/, ["neck"], ["trapezius"]],
  [/clean|snatch|thruster|swing|burpee/, ["quadriceps", "deltoids"], ["gluteal", "trapezius"]],
];
/** Sessions with no lifts in them. Enough to show the legs were used. */
const MOVES: [RegExp, Muscle[], Muscle[]][] = [
  [/run|jog|sprint|football|sport/, ["quadriceps", "calves"], ["hamstring", "gluteal"]],
  [/cycl|bike|spin/, ["quadriceps"], ["calves", "gluteal"]],
  [/walk|hike/, ["calves"], ["quadriceps"]],
  [/swim/, ["upper-back", "deltoids"], ["triceps"]],
  [/yoga|pilates/, ["abs"], ["lower-back", "hamstring"]],
];

export function musclesOf(name: string, from = RULES): { main: Muscle[]; also: Muscle[] } {
  const r = from.find(([re]) => re.test(name.toLowerCase()));
  return r ? { main: r[1], also: r[2] } : { main: [], also: [] };
}

export type Worked = Partial<Record<Muscle, number>>;
/** Sets for each muscle. One it only helps with counts for half. */
export function worked(sessions: Pick<Session, "title" | "exercises">[]): Worked {
  const out: Worked = {};
  const add = (m: Muscle[], n: number) => { for (const x of m) out[x] = (out[x] ?? 0) + n; };
  for (const s of sessions) {
    if (!s.exercises.length) { const m = musclesOf(s.title, MOVES); add(m.main, 2); add(m.also, 1); continue; }
    for (const e of s.exercises) { const m = musclesOf(e.name), own = e.on && !m.main.includes(e.on); add(own ? [e.on!] : m.main, e.sets); if (!own) add(m.also, e.sets / 2); }
  }
  return out;
}

/** "Chest 6 sets, triceps 3" */
export function sayWorked(w: Worked, most = 3): string {
  const top = (Object.entries(w) as [Muscle, number][]).sort((a, b) => b[1] - a[1]).slice(0, most);
  if (!top.length) return "";
  const s = top.map(([m, n], i) => `${MUSCLE_NAMES[m]} ${Number.isInteger(n) ? n : n.toFixed(1)}${i ? "" : n === 1 ? " set" : " sets"}`).join(", ");
  return s[0].toUpperCase() + s.slice(1);
}

const SHORT: [RegExp, string][] = [
  [/^bench$/, "Bench press"], [/^squats?$/, "Squat"], [/^(deadlifts?|dl)$/, "Deadlift"], [/^(ohp|overhead|press|shoulder press)$/, "Overhead press"],
  [/^rdls?$/, "Romanian deadlift"], [/^rows?$/, "Barbell row"], [/^pull[ -]?ups?$/, "Pull-up"], [/^chin[ -]?ups?$/, "Chin-up"], [/^push[ -]?ups?$/, "Push-up"],
  [/^curls?$/, "Biceps curl"], [/^dips?$/, "Dip"], [/^pull ?downs?$/, "Lat pulldown"], [/^push ?downs?$/, "Triceps pushdown"], [/^flys?|flyes?$/, "Chest fly"],
];
const OWN_WEIGHT = /pull.?up|chin.?up|push.?up|press.?up|\bdips?\b|crunch|sit.?up|raise|burpee|plank|lunge/i;
const words = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Your own name for it if you have used one, else the usual one. `known` is most used first. */
export function nameLift(said: string, known: string[] = []): string {
  const w = words(said);
  if (!w) return "";
  const same = known.find((k) => words(k) === w);
  if (same) return same;
  const usual = SHORT.find(([re]) => re.test(w))?.[1];
  const mine = usual && known.find((k) => words(k) === words(usual));
  if (mine) return mine;
  const near = known.find((k) => w.split(" ").every((x) => words(k).split(" ").some((y) => y.startsWith(x.replace(/s$/, "")))));
  if (near) return near;
  if (usual) return usual;
  const t = said.trim().replace(/\s+/g, " ");
  return (t[0].toUpperCase() + t.slice(1)).slice(0, 60);
}

/** Whether a name is a lift at all, and not "eggs". */
export const isLift = (said: string, known: string[] = []): boolean => {
  const w = words(said), n = nameLift(said, known);
  return !!w && (known.includes(n) || SHORT.some(([re, name]) => re.test(w) || words(name) === w) || musclesOf(said).main.length > 0);
};

/** Every plate there is in most gyms, heaviest first. */
export const PLATES_KG = [25, 20, 15, 10, 5, 2.5, 1.25];
/** What goes on each side of the bar. `over` is what the plates can't make up, both sides together. */
export function platesFor(kg: number, bar = 20): { each: number[]; over: number } | null {
  if (!(kg >= bar) || kg > 600) return null;
  const each: number[] = [];
  let side = (kg - bar) / 2;
  for (const p of PLATES_KG) while (side >= p - 1e-9) { each.push(p); side -= p; }
  return { each, over: Math.round(side * 200) / 100 };
}

/** The last time this was trained, set for set, to be done again today. */
export function repeatOf(sessions: Session[], today: string, now = Date.now()): { title: string; day: string; log: SetLog[] } | null {
  const last = [...sessions].filter((s) => s.day < today && s.exercises.length).sort((a, b) => b.day.localeCompare(a.day))[0];
  if (!last) return null;
  const sets = last.log?.length ? last.log.map((s) => ({ lift: s.lift, kg: s.kg, reps: s.reps }))
    : last.exercises.flatMap((e) => Array.from({ length: e.sets }, () => ({ lift: e.name, kg: e.topSetKg ?? 0, reps: 8 })));
  return { title: last.title, day: last.day, log: sets.slice(0, 80).map((s, i) => ({ ...s, at: new Date(now + i).toISOString() })) };
}

/**
 * "bench 80 x 5", "squat 100kg 5 reps", "3x8 @ 60", "pull ups 12".
 * With no name it is another set of the last thing. Null when it isn't a set.
 */
export function readSet(text: string, known: string[] = [], last?: string): { lift: string; kg: number; reps: number; sets: number } | null {
  const s = ` ${text.toLowerCase().replace(/[×✕]/g, "x").replace(/,/g, " ").replace(/\s+/g, " ").trim()}`;
  const n = String.raw`(\d+(?:\.\d+)?)`, unit = String.raw`\s*(kgs?|kilos?|lbs?|pounds?)?`;
  let name = "", kg = 0, reps = 0, sets = 1, u: string | undefined, m: RegExpMatchArray | null;
  if ((m = s.match(new RegExp(String.raw`^(.*?)\s(\d+)\s*x\s*(\d+)\s*(?:@|at|of)?\s*${n}${unit}$`))) && /@|at |kg|lb|kilo|pound| of /.test(s.slice(m[1].length))) {
    [name, sets, reps, kg, u] = [m[1], +m[2], +m[3], +m[4], m[5]];
  } else if ((m = s.match(new RegExp(String.raw`^(.*?)\s${n}${unit}\s*(?:x|for|\*)\s*(\d+)(?:\s*reps?)?(?:\s*(?:x|\*)\s*(\d+)(?:\s*sets?)?)?$`)))) {
    [name, kg, u, reps, sets] = [m[1], +m[2], m[3], +m[4], m[5] ? +m[5] : 1];
    // "pull ups 3x12" is three twelves, and nobody hangs 3 kg from their belt.
    if (!u && !m[5] && kg <= 10 && OWN_WEIGHT.test(name)) { sets = kg; kg = 0; }
  } else if ((m = s.match(new RegExp(String.raw`^(.*?)\s${n}\s*(kgs?|kilos?|lbs?|pounds?)\s+(\d+)(?:\s*reps?)?$`)))) {
    [name, kg, u, reps] = [m[1], +m[2], m[3], +m[4]];
  } else if ((m = s.match(/^(.*?)\s(?:x\s*)?(\d+)(?:\s*reps?)?$/)) && m[1].trim()) {
    [name, reps] = [m[1], +m[2]];
  } else return null;
  if (u && /^(lb|pound)/.test(u)) kg = Math.round(kg * 0.45359 * 2) / 2;
  const lift = name.trim() ? nameLift(name, known) : last ?? "";
  if (!lift || !/[a-z]/i.test(lift) || reps < 1 || reps > 200 || kg > 600 || sets < 1 || sets > 20 || !Number.isInteger(sets)) return null;
  return { lift, kg, reps, sets };
}

const PUSH: Muscle[] = ["chest", "triceps", "deltoids"], PULL: Muscle[] = ["upper-back", "biceps", "trapezius", "forearm"], LEGS: Muscle[] = ["quadriceps", "hamstring", "gluteal", "calves", "adductors", "lower-back"];
export function titleOf(exercises: Exercise[]): string {
  const w = worked([{ title: "", exercises }]), sum = (ms: Muscle[]) => ms.reduce((a, m) => a + (w[m] ?? 0), 0);
  const all = [["Push day", sum(PUSH)], ["Pull day", sum(PULL)], ["Leg day", sum(LEGS)]] as [string, number][];
  const total = all.reduce((a, x) => a + x[1], 0), top = all.sort((a, b) => b[1] - a[1])[0];
  return total && top[1] / total >= 0.6 ? top[0] : "Gym";
}

/** The sets of one day, folded into the shape everything else already reads. */
export function sessionOf(log: SetLog[], more: { name?: string; start?: string } = {}) {
  const by = new Map<string, SetLog[]>();
  // A warm-up is written down and counts for nothing.
  for (const s of log) if (s.kind !== "w") by.set(s.lift, [...(by.get(s.lift) ?? []), s]);
  const exercises: Exercise[] = [...by].map(([name, l]) => ({ name, sets: l.length, topSetKg: Math.max(...l.map((x) => x.kg)) || null, ...(l[0].on ? { on: l[0].on } : {}) }));
  const at = log.map((s) => s.at).sort();
  if (more.start && more.start < at[0] && Date.parse(at[0]) - Date.parse(more.start) < 3 * 3600_000) at.unshift(more.start);
  return {
    exercises, title: more.name || titleOf(exercises), at: at[0],
    minutes: at.length > 1 ? Math.min(300, Math.max(1, Math.round((Date.parse(at[at.length - 1]) - Date.parse(at[0])) / 60_000) + 2)) : 0,
    volumeKg: Math.round(log.reduce((a, s) => a + (s.secs || s.kind === "w" ? 0 : s.kg * s.reps), 0)),
  };
}

export interface Lift { name: string; best: { kg: number; reps: number | null; day: string } | null; last: { kg: number; reps: number | null; sets: number; day: string }; sessions: { day: string; kg: number }[] }
/** Each lift: the best of it, the last of it, and how it has gone. Most trained first. */
export function lifts(sessions: Session[]): Lift[] {
  const by = new Map<string, Lift>();
  for (const s of [...sessions].sort((a, b) => a.day.localeCompare(b.day))) {
    for (const e of s.exercises) {
      const kg = e.topSetKg ?? 0, reps = s.log?.filter((x) => x.lift === e.name && x.kg === kg && x.kind !== "w").reduce((a, x) => Math.max(a, x.reps), 0) || null;
      const l = by.get(e.name) ?? { name: e.name, best: null, last: { kg, reps, sets: e.sets, day: s.day }, sessions: [] };
      if (!l.best || kg > l.best.kg || (kg === l.best.kg && (reps ?? 0) > (l.best.reps ?? 0))) l.best = { kg, reps, day: s.day };
      l.last = { kg, reps, sets: e.sets, day: s.day };
      l.sessions.push({ day: s.day, kg });
      by.set(e.name, l);
    }
  }
  return [...by.values()].sort((a, b) => b.sessions.length - a.sessions.length || b.last.day.localeCompare(a.last.day));
}

/** Beats what came before. The first of anything sets the bar and beats nothing. */
export function isBest(set: { lift: string; kg: number; reps: number; kind?: SetKind }, before: Lift[], today: SetLog[]): boolean {
  if (set.kind === "w") return false;
  const was = before.find((l) => l.name === set.lift)?.best, done = today.filter((s) => s.lift === set.lift && s.kind !== "w");
  const kg = Math.max(was?.kg ?? 0, ...done.map((s) => s.kg));
  if (!was && !done.length) return false;
  if (set.kg !== kg || !kg) return set.kg > kg;
  const reps = Math.max(was?.kg === kg ? was.reps ?? 0 : 0, ...done.filter((s) => s.kg === kg).map((s) => s.reps));
  return reps > 0 && set.reps > reps;
}

export const sayKg = (kg: number) => (kg ? `${kg} kg` : "body weight");

/** One heavy rep, worked out from several. Epley's sum, which runs high past ten reps, so nothing longer is used. */
export const oneRep = (s: { kg: number; reps: number }): number => (s.kg > 0 && s.reps >= 1 && s.reps <= 12 ? Math.round((s.reps === 1 ? s.kg : s.kg * (1 + s.reps / 30)) * 2) / 2 : 0);
export interface Past { day: string; sets: SetLog[]; count: number; top: number; one: number; volume: number }
/** Every time one lift was done, newest first. Imported sessions know the count and the top weight and no more. */
export function pastOf(sessions: Session[], lift: string): Past[] {
  return sessions.flatMap((s): Past[] => {
    const e = s.exercises.find((x) => x.name === lift), sets = (s.log ?? []).filter((x) => x.lift === lift), real = sets.filter((x) => x.kind !== "w");
    if (!e && !sets.length) return [];
    return [{ day: s.day, sets, count: e?.sets ?? 0, top: e?.topSetKg ?? 0, one: Math.max(0, ...real.filter((x) => !x.secs).map(oneRep)), volume: real.reduce((a, x) => a + (x.secs ? 0 : x.kg * x.reps), 0) }];
  }).sort((a, b) => b.day.localeCompare(a.day));
}
