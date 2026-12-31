import type { Muscle } from "@/core/health/lift";

/** A hold or a slow movement. With `each`, the time is for one side. */
export interface Stretch { id: string; name: string; muscles: Muscle[]; secs: number; each?: boolean; moving?: boolean; how: string }
const s = (id: string, name: string, muscles: Muscle[], secs: number, how: string, more: Partial<Stretch> = {}): Stretch => ({ id, name, muscles, secs, how, ...more });
const each = { each: true }, moving = { moving: true };

export const STRETCHES: Stretch[] = [
  s("neck-side", "Neck, ear to shoulder", ["neck", "trapezius"], 20, "Sit tall. Let one ear drop towards the shoulder and reach the other hand to the floor. No pulling on the head.", each),
  s("chin", "Chin tuck", ["neck"], 30, "Slide your head straight back, as if making a double chin. Hold three seconds, let go, repeat.", moving),
  s("door", "Doorway chest stretch", ["chest", "deltoids", "biceps"], 30, "Forearm on a door frame, elbow at shoulder height. Step through until the front of the shoulder opens.", each),
  s("across", "Arm across", ["deltoids", "upper-back"], 25, "Bring one arm across your chest and hold it above the elbow. Keep the shoulder down.", each),
  s("overhead", "Overhead triceps stretch", ["triceps"], 25, "Hand down your back, elbow to the ceiling. Ease it back with the other hand.", each),
  s("wrists", "Wrist stretch", ["forearm"], 20, "Arm straight, palm up. Draw the fingers back, then turn the palm down and do it again.", each),
  s("lats", "Kneeling lat reach", ["upper-back"], 40, "Kneel in front of a chair, elbows on the seat, hands together. Sink your chest towards the floor."),
  s("child", "Child's pose", ["upper-back", "lower-back"], 45, "Knees wide, sit back on your heels, arms long in front. Breathe into your back."),
  s("cat", "Cat and cow", ["lower-back", "abs"], 45, "On hands and knees. Round the whole back up, then let it sag, moving with your breath.", moving),
  s("thread", "Thread the needle", ["upper-back", "deltoids"], 30, "On hands and knees. Slide one arm under the other until your shoulder and ear reach the floor.", each),
  s("open", "Open book", ["chest", "obliques"], 35, "On your side, knees bent. Open the top arm behind you and follow it with your eyes.", each),
  s("cobra", "Cobra", ["abs"], 30, "Face down, hands under the shoulders. Press up as far as is comfortable, hips on the floor."),
  s("twist", "Lying twist", ["obliques", "lower-back"], 35, "On your back. Drop both knees to one side and look the other way.", each),
  s("side", "Standing side bend", ["obliques", "upper-back"], 20, "Cross your feet, reach one arm over your head and lean away from it.", each),
  s("hipflex", "Kneeling hip flexor", ["quadriceps"], 40, "One knee down, other foot in front. Tuck your pelvis under and shift forward a little. A small move, felt at the front of the hip.", each),
  s("quad", "Standing quad stretch", ["quadriceps"], 30, "Hold a wall. Heel to your backside, knees together, hips forward.", each),
  s("pigeon", "Figure four", ["gluteal"], 40, "On your back, one ankle over the other knee. Pull that thigh in.", each),
  s("ham", "Lying hamstring stretch", ["hamstring"], 40, "On your back, a towel round one foot. Raise the leg nearly straight until it pulls gently.", each),
  s("fold", "Forward fold", ["hamstring", "calves"], 40, "Feet hip width, knees soft. Hinge down and let your head hang."),
  s("frog", "Frog stretch", ["adductors"], 45, "On your forearms and knees, knees wide, shins parallel. Rock the hips back slowly.", moving),
  s("butterfly", "Butterfly", ["adductors"], 40, "Soles of the feet together. Sit tall and let the knees fall. Don't push them."),
  s("calf", "Wall calf stretch", ["calves"], 30, "Back leg straight, heel down, toes ahead. Lean in, then bend that knee for the deeper muscle.", each),
  s("shin", "Kneeling shin stretch", ["tibialis"], 25, "Kneel with the tops of your feet flat and sit back gently on your heels."),
  s("greatest", "Lunge and reach", ["quadriceps", "gluteal", "obliques"], 30, "Long lunge, both hands down inside the front foot. Turn and reach the near hand to the ceiling, then back.", { each: true, moving: true }),
  s("swings", "Leg swings", ["hamstring", "gluteal"], 20, "Hold a wall. Swing one leg forward and back, easy, a little higher each time.", { each: true, moving: true }),
  s("circles", "Arm circles", ["deltoids"], 30, "Small circles growing to big ones, then the other way.", moving),
  s("squat", "Deep squat hold", ["adductors", "gluteal", "calves"], 45, "Heels down, elbows inside the knees. Hold something in front of you if you tip back."),
  s("inch", "Inchworm", ["hamstring", "abs", "chest"], 40, "Hands to the floor, walk out to a plank, walk back, stand up.", moving),
  s("hang", "Easy hang", ["upper-back", "forearm"], 30, "Hang from a bar and let the shoulders open. Keep your feet on something if that is too much."),
];
export const stretchAt = (id: string): Stretch => STRETCHES.find((x) => x.id === id)!;
export const stretchesFor = (m: Muscle): Stretch[] => STRETCHES.filter((x) => x.muscles.includes(m)).sort((a, b) => a.muscles.indexOf(m) - b.muscles.indexOf(m));

export interface Routine { id: string; name: string; when: string; of: string[] }
export const ROUTINES: Routine[] = [
  { id: "wake", name: "Morning", when: "Before you sit down for the day", of: ["cat", "child", "greatest", "side", "fold"] },
  { id: "before", name: "Before lifting", when: "Moving, not holding. Then warm up with light sets of the first lift", of: ["circles", "swings", "greatest", "inch", "squat"] },
  { id: "after", name: "After lifting", when: "Head to foot, held", of: ["door", "overhead", "lats", "hipflex", "ham", "pigeon", "calf"] },
  { id: "desk", name: "At the desk", when: "Every couple of hours, in a chair or beside it", of: ["chin", "neck-side", "wrists", "door", "side", "quad"] },
  { id: "hips", name: "Hips", when: "If squatting feels tight, or after a day sitting", of: ["hipflex", "pigeon", "frog", "butterfly", "squat"] },
  { id: "shoulders", name: "Shoulders and upper back", when: "After pressing, or a week of typing", of: ["thread", "open", "across", "lats", "hang"] },
  { id: "run", name: "After a run", when: "Once your breathing has settled", of: ["calf", "quad", "ham", "hipflex", "shin"] },
  { id: "sleep", name: "Before bed", when: "Slow, lights low", of: ["child", "twist", "butterfly", "pigeon", "fold"] },
];
/** One line for each thing to do, sides counted separately. */
export interface Step { stretch: Stretch; side: "" | "left" | "right"; secs: number }
export const stepsOf = (ids: string[]): Step[] => ids.map(stretchAt).filter(Boolean).flatMap((x): Step[] => (x.each ? (["left", "right"] as const).map((side) => ({ stretch: x, side, secs: x.secs })) : [{ stretch: x, side: "", secs: x.secs }]));
/** A few seconds to change over are part of how long it takes. */
export const CHANGE = 5;
export const minutesOf = (ids: string[]): number => Math.max(1, Math.round(stepsOf(ids).reduce((a, x) => a + x.secs + CHANGE, 0) / 60));
