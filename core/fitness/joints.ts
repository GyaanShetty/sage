import type { Muscle, Session } from "@/core/health/lift";
import type { Source } from "./good";

/**
 * Training for what joins the muscles up: ankles, knees, hips, back, neck,
 * shoulders, elbows, wrists, and the tendons that cross them.
 *
 * Every joint has three sets that follow on from each other. Start keeps it
 * moving and holds it still under load. Load is slow and heavy, which is what a
 * tendon grows from. Spring asks it to be quick again.
 */
export type JointId = "neck" | "shoulder" | "elbow" | "wrist" | "back" | "hip" | "knee" | "ankle";
export type Level = "start" | "load" | "spring";
export const LEVELS: [Level, string][] = [["start", "Start"], ["load", "Load"], ["spring", "Spring"]];

/** `tempo` is seconds for each part of one rep, said as `cue`. With `secs` it is held, or kept moving, for that long. */
export interface Drill {
  id: string; name: string; sort: "move" | "hold" | "slow" | "quick"; muscle: Muscle; sets: number; each?: true; kit?: string; rest?: number;
  secs?: number; reps?: number; tempo?: [number, number, number]; cue?: [string, string, string]; how: string; next: string;
}
type Extra = Partial<Pick<Drill, "each" | "kit" | "rest" | "cue">>;
const each = { each: true } as const;
const move = (id: string, name: string, muscle: Muscle, sets: number, secs: number, how: string, next: string, more: Extra = {}): Drill => ({ id, name, sort: "move", muscle, sets, secs, how, next, ...more });
const hold = (id: string, name: string, muscle: Muscle, sets: number, secs: number, how: string, next: string, more: Extra = {}): Drill => ({ id, name, sort: "hold", muscle, sets, secs, how, next, ...more });
const slow = (id: string, name: string, muscle: Muscle, sets: number, reps: number, tempo: [number, number, number], how: string, next: string, more: Extra = {}): Drill => ({ id, name, sort: "slow", muscle, sets, reps, tempo, how, next, ...more });
const quick = (id: string, name: string, muscle: Muscle, sets: number, secs: number, how: string, next: string, more: Extra = {}): Drill => ({ id, name, sort: "quick", muscle, sets, secs, how, next, ...more });
const lower: Extra = { cue: ["Lower", "Pause", "Back up"] };

export const DRILLS: Drill[] = [
  // ankle
  move("ankle-circles", "Ankle circles", "tibialis", 1, 30, "Sit with one foot off the floor. Draw the biggest circle your foot can, slowly, and change direction halfway.", "Do them standing on the other leg.", each),
  move("knee-wall", "Knee to wall", "calves", 1, 40, "Foot flat, toes a few centimetres from a wall. Bend the knee to touch it and come back, heel down the whole time.", "Slide the foot a centimetre further from the wall.", each),
  move("balance", "One-leg balance", "tibialis", 2, 40, "Stand on one bare foot with the knee soft. Keep the big toe down and let the ankle do the work.", "Close your eyes, then stand on a folded towel.", each),
  hold("calf-hold", "Calf raise hold", "calves", 3, 30, "Both heels up as high as they go and stay there, weight over the big toes. Fingertips on a wall for balance.", "Use one leg. Then hold a dumbbell.", { rest: 40 }),
  slow("calf-slow", "Single-leg calf raise", "calves", 3, 8, [3, 1, 3], "Ball of one foot on a step. Up for three, down for three until the heel is below the step. Use both legs if one is too much.", "Hold a dumbbell on the same side once eight is easy.", { ...each, kit: "a step" }),
  slow("soleus-slow", "Bent-knee calf raise", "calves", 2, 10, [2, 1, 3], "As before, with the knee bent and kept bent. This is the deep calf muscle, the one that does most when you run.", "Sit down and put a weight on the knee.", { ...each, kit: "a step" }),
  slow("tib-slow", "Wall tibialis raise", "tibialis", 2, 15, [1, 1, 2], "Back against a wall, feet a step in front. Pull your toes up towards your shins and lower them slowly.", "Walk your feet further out.", { rest: 40 }),
  quick("pogo", "Pogo hops", "calves", 3, 20, "Small quick hops on both feet, knees nearly straight. Think of a hot floor. Land on the balls of your feet.", "Ten seconds more, then one leg.", { rest: 50 }),
  quick("hop-stick", "Hop and stick", "calves", 2, 25, "Hop forward off one foot, land on the same one and stand still for two seconds before the next.", "Hop sideways, then further.", each),
  // knee
  move("knee-rock", "Half-kneeling knee rock", "quadriceps", 1, 40, "One knee down on something soft. Rock forward so the front knee goes past the toes, heel down, and come back.", "Put the front foot on a low step.", each),
  move("sit-stand", "Slow sit to stand", "quadriceps", 1, 45, "Stand up from a chair and sit back down without dropping. Knees follow your toes.", "Use a lower chair, then one leg."),
  hold("wall-sit", "Wall sit", "quadriceps", 4, 40, "Back flat on a wall, thighs as low as you can hold without pain. Push through the whole foot.", "Go lower, then do it on one leg.", { rest: 45 }),
  slow("squat-slow", "Tempo goblet squat", "quadriceps", 4, 8, [3, 1, 3], "Hold a weight at your chest. Three seconds down, three up, no bounce. Heels on a book if they lift.", "Add weight every week you finish all four sets.", { kit: "a dumbbell", rest: 75, ...lower }),
  slow("step-down", "Slow step-down", "quadriceps", 2, 8, [4, 0, 1], "Stand on a step on one leg. Lower the other heel to tap the floor over four seconds. Knee in line with the second toe.", "Use a higher step, then hold a weight.", { ...each, kit: "a step", ...lower }),
  slow("leg-slide", "Sliding leg curl", "hamstring", 3, 8, [4, 0, 1], "On your back, heels on a towel, hips up. Slide the heels away slowly, then pull them in. Drop your hips for the way back if you need to.", "One leg at a time.", { kit: "a towel", rest: 50, cue: ["Slide out", "Pause", "Pull in"] }),
  quick("drop-land", "Drop landing", "quadriceps", 3, 25, "Step off a low step and land softly on both feet, knees bent and apart. Stand, step back up, repeat.", "A higher step, then land on one leg.", { kit: "a step", rest: 50 }),
  quick("split-jump", "Split squat jump", "quadriceps", 3, 20, "From a split squat, jump and land in the same place. Quiet feet. Change legs each jump once that is easy.", "Jump higher before you do more.", { rest: 60 }),
  // hip
  move("hip-circles", "Hip circles", "gluteal", 1, 40, "On hands and knees. Draw a big slow circle with one knee: out, back, in. Nothing else moves.", "Do them standing.", each),
  move("switches", "Shin box switches", "gluteal", 1, 45, "Sit with both knees bent to one side. Keep your feet where they are and swing the knees over to the other.", "Take your hands off the floor."),
  hold("bridge-hold", "Glute bridge hold", "gluteal", 3, 30, "On your back, heels close. Hips up until your body is one line, and hold.", "One leg.", { rest: 35 }),
  hold("squeeze", "Adductor squeeze", "adductors", 3, 20, "On your back, knees bent, a cushion or a ball between them. Squeeze hard and steady.", "Straight legs, ball between the ankles.", { kit: "a cushion", rest: 30 }),
  slow("hinge-one", "Single-leg Romanian deadlift", "hamstring", 3, 8, [3, 1, 2], "Stand on one leg. Tip forward from the hip with a flat back until you feel the hamstring, then stand tall.", "Hold a dumbbell in the opposite hand.", { ...each, ...lower }),
  slow("split-slow", "Split squat", "quadriceps", 2, 8, [3, 1, 2], "Long stance. Lower straight down until the back knee is just off the floor.", "Raise the back foot, then add weight.", { ...each, ...lower }),
  hold("copenhagen", "Copenhagen plank", "adductors", 2, 20, "On your side, top knee on a chair, bottom leg free. Lift your hips and hold.", "Put the ankle on the chair in place of the knee.", { ...each, kit: "a chair" }),
  quick("skaters", "Skater hops", "gluteal", 3, 25, "Hop sideways from one foot to the other and stop for a beat on each landing.", "Wider, then lower.", { rest: 50 }),
  quick("knee-drive", "Fast step-up", "quadriceps", 2, 20, "One foot on a step. Drive up hard, other knee high, and come down under control.", "A higher step.", { ...each, kit: "a step" }),
  // back
  move("cat-cow", "Cat and cow", "lower-back", 1, 45, "On hands and knees. Round the whole back up, then let it sag, moving with your breath.", "Move one bit of the spine at a time."),
  hold("bird-dog", "Bird dog", "lower-back", 2, 25, "On hands and knees. One arm and the opposite leg out long. Keep your hips level enough to hold a cup of tea.", "Draw small squares with the hand and foot.", each),
  hold("side-plank", "Side plank", "obliques", 2, 25, "Elbow under your shoulder, body in one line, hips forward.", "Raise the top leg.", each),
  slow("back-slow", "Back extension", "lower-back", 3, 10, [2, 1, 3], "Face down, hands by your ears. Lift your chest a hand's width with your feet on the floor, and lower slowly.", "Do it over a bench, then hold a plate.", { rest: 50 }),
  slow("hinge", "Tempo Romanian deadlift", "hamstring", 3, 8, [3, 1, 2], "Push your hips back with soft knees and a flat back. The weight stays against your legs.", "More weight. A spine is meant to be loaded.", { kit: "two dumbbells", rest: 75, ...lower }),
  quick("suitcase", "Suitcase carry", "obliques", 2, 35, "Walk tall with one heavy weight at your side and don't lean. No room, so march on the spot.", "Heavier before longer.", { ...each, kit: "a dumbbell" }),
  quick("swing", "Kettlebell swing", "gluteal", 3, 20, "Snap your hips forward and let the weight float to chest height. Your arms only hold on.", "Heavier once every rep looks the same.", { kit: "a kettlebell", rest: 60 }),
  // neck
  move("neck-look", "Slow look, side to side", "neck", 1, 45, "Sit tall. Turn to look over one shoulder, wait a breath, and go to the other.", "Nod gently at each end."),
  move("chin-tuck", "Chin tuck", "neck", 1, 40, "Slide your head straight back, as if making a double chin. Three seconds there, then let go.", "Do it lying down, lifting the head a centimetre."),
  hold("neck-front", "Neck push, forehead", "neck", 3, 12, "Palm on your forehead. Push your head into it and let nothing move. About half as hard as you could.", "Push harder, not longer.", { rest: 15 }),
  hold("neck-side", "Neck push, side", "neck", 2, 12, "Palm on the side of your head. Push into it without tipping.", "Push harder, not longer.", each),
  slow("neck-curl", "Lying neck curl", "neck", 2, 10, [2, 1, 3], "On your back, chin tucked. Lift your head a few centimetres and lower it slowly.", "Fifteen reps before any weight.", { rest: 50 }),
  slow("neck-ext", "Neck extension", "neck", 2, 10, [2, 1, 3], "Face down with your head over the edge of a bed. From level, look slightly up, then lower.", "A small plate on a towel, held at the back of the head.", { rest: 50 }),
  // shoulder
  move("arm-circles", "Slow arm circles", "deltoids", 1, 40, "One arm, as big a circle as the joint allows, ribs still. Ten seconds each way round.", "Hold a tin of beans.", each),
  move("wall-slides", "Wall slides", "trapezius", 1, 45, "Forearms on a wall. Slide them up into a Y and lean in a little at the top.", "Lift your hands off the wall at the top."),
  hold("push-out", "Outward push into a door frame", "deltoids", 2, 25, "Elbow bent and tucked at your side, back of the hand on the frame. Push outwards without moving.", "Push harder, then move on to a band.", each),
  hold("easy-hang", "Dead hang", "forearm", 3, 20, "Hang from a bar and let the shoulders open. Keep your toes on a chair if that is too much.", "Ten seconds more at a time.", { kit: "a bar", rest: 45 }),
  slow("band-out", "Band outward turn", "deltoids", 2, 12, [2, 1, 3], "Elbow at your side, bent square. Turn the hand away from your belly against a band.", "Raise the elbow to shoulder height.", { ...each, kit: "a band" }),
  slow("y-slow", "Prone Y shrug", "trapezius", 3, 10, [2, 1, 3], "Face down, arms up in a Y, thumbs to the ceiling. Lift from the shoulder blades.", "Hold something small in each hand.", { rest: 45 }),
  slow("push-slow", "Tempo push-up", "chest", 3, 8, [3, 1, 2], "Three seconds down. At the top push the floor away until your upper back rounds a little.", "Feet on a step.", { rest: 60, ...lower }),
  quick("wall-drop", "Wall push and catch", "chest", 3, 20, "Stand an arm's length from a wall. Push off so your hands leave it, and catch yourself softly.", "Step further away, then use a table.", { rest: 45 }),
  quick("ball-wall", "Ball dribble on a wall", "deltoids", 2, 20, "Arm straight up by your ear. Bounce a ball fast against the wall with small quick taps.", "A heavier ball.", { ...each, kit: "a ball" }),
  // elbow
  move("elbow-turns", "Elbow bends and turns", "biceps", 1, 40, "Bend and straighten fully, turning the palm up at the top and down at the bottom.", "Hold a light weight."),
  hold("wrist-up-hold", "Wrist-up hold", "forearm", 3, 30, "Forearm on a table, palm down, hand over the edge holding a weight. Keep the wrist level. This loads the outside of the elbow.", "One step heavier.", { ...each, kit: "a dumbbell" }),
  hold("curl-hold", "Halfway curl hold", "biceps", 3, 25, "Hold dumbbells with your elbows bent square and don't let them sink.", "Heavier.", { kit: "two dumbbells", rest: 45 }),
  slow("rev-wrist", "Reverse wrist curl", "forearm", 3, 10, [1, 0, 4], "Palm down, forearm on a table. Help the weight up with the other hand, then lower it over four seconds.", "Half a kilo at a time.", { ...each, kit: "a dumbbell" }),
  slow("hammer-slow", "Hammer curl", "biceps", 3, 8, [3, 0, 3], "Thumbs up, elbows still, three seconds each way. All the way straight at the bottom.", "Add weight when all three sets are clean.", { kit: "two dumbbells", rest: 60 }),
  slow("tri-slow", "Overhead triceps extension", "triceps", 3, 8, [3, 0, 3], "One weight behind your head in both hands. Lower until you feel the stretch above the elbow.", "Add weight when all three sets are clean.", { kit: "a dumbbell", rest: 60, ...lower }),
  quick("fast-press", "Fast band pushdown", "triceps", 3, 20, "A light band over a door. Snap the elbows straight and let them come back quickly.", "More speed before more band.", { kit: "a band", rest: 45 }),
  // wrist
  move("wrist-circles", "Wrist circles", "forearm", 1, 30, "Fists loose, elbows at your sides. Slow full circles, then the other way.", "Straight arms."),
  move("wrist-rocks", "Wrist rocks", "forearm", 1, 45, "On hands and knees. Rock forward over your hands, back, then turn the fingers towards you and do it gently again.", "Shift more weight on to your hands."),
  move("spreads", "Finger spreads", "forearm", 1, 30, "A rubber band round your fingertips. Open the hand against it and close slowly.", "A second band.", { ...each, kit: "a rubber band" }),
  hold("towel", "Towel squeeze", "forearm", 3, 15, "Roll up a towel and crush it. Keep the wrist straight.", "Hang from it.", { ...each, kit: "a towel" }),
  slow("wrist-slow", "Wrist curl", "forearm", 3, 12, [2, 1, 3], "Forearm on your thigh, palm up. Let the weight roll down to your fingertips, then curl it back.", "One step heavier.", { ...each, kit: "a dumbbell" }),
  slow("rev-slow", "Reverse wrist curl", "forearm", 2, 12, [2, 1, 3], "The same, palm down and much lighter.", "Half a kilo at a time.", { ...each, kit: "a dumbbell" }),
  quick("finger-wall", "Fingertip wall push-off", "forearm", 3, 20, "Lean on a wall on your fingertips. Push off and catch yourself on them.", "Step further away.", { rest: 40 }),
];
const AT = new Map(DRILLS.map((d) => [d.id, d]));
export const drillAt = (id: string): Drill => AT.get(id)!;

export interface Joint { id: JointId; name: string; many: string; kind: string; cords: string; does: string; test: string; good: string; sets: Partial<Record<Level, string[]>> }
export const JOINTS: Joint[] = [
  { id: "neck", name: "Neck", many: "neck", kind: "Seven small joints, stacked", cords: "No long tendon. Short muscles hold it up all day.", does: "Carries about five kilos of head. Leaning over a phone makes that much harder work.", test: "Lie down, tuck your chin and lift your head a centimetre.", good: "Steady for 30 seconds without shaking.", sets: { start: ["neck-look", "chin-tuck", "neck-front", "neck-side"], load: ["chin-tuck", "neck-curl", "neck-ext", "neck-side"] } },
  { id: "shoulder", name: "Shoulder", many: "shoulders", kind: "Ball in a shallow socket", cords: "Rotator cuff, and the long head of the biceps", does: "Moves further than any other joint and has the least bone holding it in, so the cuff has to.", test: "One hand over your shoulder, the other up your back. Then swap.", good: "Fingers within a hand's length, and both sides alike.", sets: { start: ["arm-circles", "wall-slides", "push-out", "easy-hang"], load: ["wall-slides", "band-out", "y-slow", "push-slow"], spring: ["arm-circles", "push-slow", "wall-drop", "ball-wall"] } },
  { id: "elbow", name: "Elbow", many: "elbows", kind: "Hinge, with a turn in the forearm", cords: "Biceps, triceps, and the two cords that make tennis and golfer's elbow", does: "Bends, straightens, and turns your palm over. It usually gets sore from gripping.", test: "Lift a full kettle with your arm straight and palm down.", good: "No pain on the outside of the elbow.", sets: { start: ["elbow-turns", "wrist-up-hold", "curl-hold"], load: ["elbow-turns", "rev-wrist", "hammer-slow", "tri-slow"], spring: ["elbow-turns", "hammer-slow", "fast-press"] } },
  { id: "wrist", name: "Wrist and fingers", many: "wrists and fingers", kind: "Two rows of small bones", cords: "The long finger tendons, which start up at the elbow", does: "Passes everything you lift or type into your forearm.", test: "Palms together at your chest. Lower the hands without letting the palms part.", good: "Forearms in one straight line.", sets: { start: ["wrist-circles", "wrist-rocks", "spreads", "towel"], load: ["wrist-rocks", "wrist-slow", "rev-slow", "easy-hang"], spring: ["wrist-rocks", "towel", "finger-wall"] } },
  { id: "back", name: "Lower back", many: "lower back", kind: "Five joints, stacked", cords: "The long cords either side of the spine", does: "Passes force between your legs and your arms, and is happier used than rested.", test: "Side plank, one side and then the other.", good: "45 seconds each, and no more than a few seconds apart.", sets: { start: ["cat-cow", "bird-dog", "side-plank"], load: ["cat-cow", "back-slow", "hinge", "side-plank"], spring: ["cat-cow", "suitcase", "swing"] } },
  { id: "hip", name: "Hip", many: "hips", kind: "Ball in a deep socket", cords: "Groin, hip flexor, high hamstring and glute tendons", does: "The strongest joint you have. When it is stiff the knee and the back pay for it.", test: "On your back at the edge of a bed, hug one knee and let the other leg hang.", good: "The hanging thigh drops level with the bed.", sets: { start: ["hip-circles", "switches", "bridge-hold", "squeeze"], load: ["switches", "hinge-one", "split-slow", "copenhagen"], spring: ["hip-circles", "copenhagen", "skaters", "knee-drive"] } },
  { id: "knee", name: "Knee", many: "knees", kind: "Hinge", cords: "Patellar tendon below the kneecap, quad tendon above, hamstrings behind", does: "Bends and straightens, and takes several times your weight on a landing.", test: "Sit down on a chair and stand up again on one leg.", good: "Five each side, knee over your toes, no pain.", sets: { start: ["knee-rock", "sit-stand", "wall-sit"], load: ["knee-rock", "squat-slow", "step-down", "leg-slide"], spring: ["knee-rock", "step-down", "drop-land", "split-jump"] } },
  { id: "ankle", name: "Ankle", many: "ankles", kind: "Hinge, with a joint below it that tips", cords: "Achilles, the thickest tendon in the body, and the shin and side tendons", does: "The first thing to meet the ground. A stiff one sends the problem up to the knee.", test: "Foot a hand's width from a wall. Touch the wall with your knee, heel down.", good: "You can, and both sides are the same.", sets: { start: ["ankle-circles", "knee-wall", "calf-hold", "balance"], load: ["knee-wall", "calf-slow", "soleus-slow", "tib-slow"], spring: ["balance", "calf-slow", "pogo", "hop-stick"] } },
];
export const jointAt = (id: string): Joint | undefined => JOINTS.find((j) => j.id === id);
export const levelsOf = (j: Joint): Level[] => LEVELS.map(([l]) => l).filter((l) => j.sets[l]);

/** Sets made of more than one joint. */
export interface Mix { id: string; name: string; when: string; joints: JointId[]; level: Level; of: string[] }
export const MIXES: Mix[] = [
  { id: "daily", name: "Every joint, once", when: "Most mornings. Nothing heavy, so no day off needed", joints: ["neck", "shoulder", "wrist", "back", "hip", "knee", "ankle"], level: "start", of: ["neck-look", "arm-circles", "wrist-circles", "cat-cow", "hip-circles", "knee-rock", "ankle-circles"] },
  { id: "legs", name: "Runner's legs", when: "Twice a week, away from hard runs", joints: ["ankle", "knee", "hip"], level: "load", of: ["knee-wall", "calf-slow", "step-down", "copenhagen"] },
  { id: "desk", name: "Desk hands and neck", when: "After a long day at the keyboard", joints: ["neck", "wrist", "shoulder"], level: "start", of: ["neck-look", "chin-tuck", "wall-slides", "wrist-rocks", "spreads"] },
  { id: "arms", name: "Lifter's elbows and shoulders", when: "After an upper-body day, twice a week", joints: ["elbow", "shoulder", "wrist"], level: "load", of: ["band-out", "y-slow", "rev-wrist", "hammer-slow"] },
  { id: "bounce", name: "Jump and land", when: "Once a week, once Load is easy", joints: ["ankle", "knee", "hip"], level: "spring", of: ["ankle-circles", "pogo", "drop-land", "skaters", "hop-stick"] },
];

/** One thing to do in the player: a side, a set, how long, and how long to rest before it. */
export interface Step { drill: Drill; side: "" | "left" | "right"; set: number; secs: number; rest: number }
export const timeOf = (d: Drill): number => d.secs ?? d.reps! * d.tempo!.reduce((a, x) => a + x, 0);
const READY = 8, SWAP = 6, TURN = 20;
export const stepsOf = (ids: string[]): Step[] => ids.flatMap((id) => {
  const d = drillAt(id), secs = timeOf(d);
  return Array.from({ length: d.sets }, (_, i): Step[] => {
    const rest = i === 0 ? READY : d.rest ?? TURN;
    return d.each ? [{ drill: d, side: "left", set: i + 1, secs, rest }, { drill: d, side: "right", set: i + 1, secs, rest: SWAP }] : [{ drill: d, side: "", set: i + 1, secs, rest }];
  }).flat();
});
export const minutesOf = (ids: string[]): number => Math.max(1, Math.round(stepsOf(ids).reduce((a, s) => a + s.secs + s.rest, 0) / 60));
export const sayDrill = (d: Drill): string => `${d.sets > 1 ? `${d.sets} × ` : ""}${d.reps ?? `${d.secs} s`}${d.each ? " a side" : ""}`;
export const sayTempo = (d: Drill): string => { const c = d.cue ?? ["Up", "Hold", "Down"]; return (d.tempo ?? []).map((n, i) => (n ? `${c[i].toLowerCase()} ${n}` : "")).filter(Boolean).join(", "); };
/** Where in a slow set you are, `gone` seconds into it. */
export function beat(d: Drill, gone: number): { rep: number; cue: string; left: number } | null {
  if (!d.tempo || !d.reps) return null;
  const one = d.tempo.reduce((a, x) => a + x, 0), g = Math.max(0, Math.min(gone, one * d.reps - 1)); let t = g % one, i = 0;
  while (t >= d.tempo[i]) t -= d.tempo[i++];
  return { rep: Math.floor(g / one) + 1, cue: (d.cue ?? ["Up", "Hold", "Down"])[i], left: d.tempo[i] - t };
}

/* What was done is kept as a workout of this type, with the set's name as its note. */
export const TYPE = "Joints";
export const noteOf = (j: Joint, l: Level): string => `${j.name}, ${l}`;
const plan = (note: string): { joints: JointId[]; level: Level } | null => {
  const mix = MIXES.find((m) => m.name === note); if (mix) return mix;
  const j = JOINTS.find((x) => note.startsWith(`${x.name}, `)), level = LEVELS.find(([l]) => note.endsWith(`, ${l}`))?.[0];
  return j && level ? { joints: [j.id], level } : null;
};
type Kept = Pick<Session, "day" | "title" | "note">;
/** The last time a joint was trained here, and the last time it was loaded. */
export function lastOf(sessions: Kept[], id: JointId): { day: string; level: Level; loaded: string | null; times: number } | null {
  const mine = sessions.filter((s) => s.title === TYPE && s.note).map((s) => ({ day: s.day, ...plan(s.note!) })).filter((s): s is { day: string; joints: JointId[]; level: Level } => !!s.joints?.includes(id)).sort((a, b) => b.day.localeCompare(a.day));
  return mine.length ? { day: mine[0].day, level: mine[0].level, loaded: mine.find((s) => s.level !== "start")?.day ?? null, times: mine.length } : null;
}
const apart = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** Whether today is a day to load it. Heavy work wants a clear day after it; moving it doesn't. */
export function readyOf(last: ReturnType<typeof lastOf>, today: string): { rest: boolean; say: string } {
  if (!last || !today) return { rest: false, say: today ? "Not trained here yet. Begin with Start." : "" };
  const since = last.loaded ? apart(last.loaded, today) : 9, ago = apart(last.day, today), when = ago <= 0 ? "today" : ago === 1 ? "yesterday" : `${ago} days ago`;
  if (since < 2) return { rest: true, say: `Loaded ${since <= 0 ? "today" : "yesterday"}. Leave heavy work until ${since <= 0 ? "the day after tomorrow" : "tomorrow"}; Start is fine.` };
  return { rest: false, say: `Last trained ${when}. Ready to load.` };
}

const WORDS: [RegExp, JointId][] = [[/ankle|achill|foot|feet|heel|shin|calf/, "ankle"], [/knee|patell|jumper/, "knee"], [/hip|groin|glute/, "hip"], [/neck/, "neck"], [/shoulder|rotator|cuff/, "shoulder"], [/elbow|tennis|golfer|biceps|triceps/, "elbow"], [/wrist|finger|hand|grip|thumb/, "wrist"], [/back|spine|lumbar/, "back"]];
export const jointFrom = (said: string): JointId | null => WORDS.find(([re]) => re.test(said.toLowerCase()))?.[1] ?? null;

export const JOINT_SOURCES: Source[] = [
  { id: "bohm", who: "Bohm and others, 2015", what: "How tendons answer to training, 27 studies", doi: "10.1186/s40798-015-0009-9" },
  { id: "beyer", who: "Beyer and others, 2015", what: "Slow and heavy against heel drops for a sore Achilles", doi: "10.1177/0363546515584760" },
  { id: "kongsgaard", who: "Kongsgaard and others, 2009", what: "Injections, slow squats and heavy slow training for a sore patellar tendon", doi: "10.1111/j.1600-0838.2009.00949.x" },
  { id: "silbernagel", who: "Silbernagel and others, 2007", what: "Keeping up sport during Achilles rehab", doi: "10.1177/0363546506298279" },
  { id: "schiftan", who: "Schiftan and others, 2015", what: "Balance training and ankle sprains, 7 trials", doi: "10.1016/j.jsams.2014.04.005" },
  { id: "lauersen", who: "Lauersen and others, 2014", what: "Exercise to prevent sports injuries, 25 trials", doi: "10.1136/bjsports-2013-092538" },
  { id: "haroy", who: "Harøy and others, 2019", what: "One groin exercise across 35 football teams", doi: "10.1136/bjsports-2017-098937" },
  { id: "afonso", who: "Afonso and others, 2021", what: "Strength training against stretching for range, 11 trials", doi: "10.3390/healthcare9040427" },
  { id: "wallis", who: "Wallis and others, 2024", what: "Exercise and hands-on treatment for tennis elbow, 23 trials", doi: "10.1002/14651858.CD013042.pub2" },
];
export const JOINT_RULES: { title: string; text: string; from?: string[] }[] = [
  { title: "Weight is what counts", text: "Tendons get stiffer and stronger when trained. How heavy it was made the difference. Lifting, lowering or holding did not.", from: ["bohm"] },
  { title: "Slow is as good as anything", text: "For a sore Achilles, slow heavy sets worked as well as the classic heel drops, and people skipped fewer sessions. At the knee, they held up at six months where injections had faded.", from: ["beyer", "kongsgaard"] },
  { title: "Give it time", text: "After a Load or Spring day, leave that joint alone or do Start the next. A tendon changes more slowly than a muscle, so judge it after twelve weeks." },
  { title: "A little ache is allowed", text: "People who kept running and jumping within a pain limit did no worse than those who stopped. Keep it mild, and back to normal by the next morning. If not, do less.", from: ["silbernagel"] },
  { title: "Balance looks after ankles", text: "Athletes who did balance work had about a third fewer sprains. The proof is firmest if you have sprained one before.", from: ["schiftan"] },
  { title: "Strong beats stretchy", text: "Strength training cut sports injuries to under a third in the trials. Stretching alone made no difference to them.", from: ["lauersen"] },
  { title: "One groin exercise does a lot", text: "Footballers who did the Copenhagen plank through the season were 41% less likely to report groin trouble.", from: ["haroy"] },
  { title: "Lifting loosens you as well", text: "Over a full range, strength training added about as much movement as stretching did.", from: ["afonso"] },
  { title: "Elbows are slower to settle", text: "For tennis elbow, exercise helped pain only a little and the gain did not last in the trials. Ease off gripping as well.", from: ["wallis"] },
];
export const JOINT_STOP = ["A pop, then swelling or a gap you can feel", "You can't put weight on it or move it", "It locks, or gives way under you", "It is hot, red and swollen", "Numbness, tingling or weakness down an arm or a leg", "Pain that wakes you at night"];
