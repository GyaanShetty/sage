import type { Muscle } from "@/core/health/lift";

/** What it takes to do one. "gym" is a bar, a cable or a machine. */
export type Kit = "gym" | "bells" | "none";
export const KITS: [Kit, string][] = [["gym", "Gym"], ["bells", "Dumbbells"], ["none", "No kit"]];

/**
 * The lifts, best first for each muscle.
 *
 * Every name is one the log already understands, so a set of it lights the
 * right part of the figure. `secs` marks the ones held rather than counted.
 */
export interface Move { name: string; muscle: Muscle; kit: Kit; sets: number; reps: [number, number]; how: string; miss: string; secs?: boolean; big?: boolean }
const m = (name: string, muscle: Muscle, kit: Kit, sets: number, lo: number, hi: number, how: string, miss: string, more: Partial<Move> = {}): Move => ({ name, muscle, kit, sets, reps: [lo, hi], how, miss, ...more });
const big = { big: true }, held = { secs: true };

export const MOVES: Move[] = [
  m("Bench press", "chest", "gym", 3, 5, 8, "Shoulder blades pulled back and down, feet planted. Lower to the bottom of the chest, elbows about 45° from your sides, then press up and slightly back.", "Bouncing the bar off your chest, or lifting your hips off the bench.", big),
  m("Incline dumbbell bench press", "chest", "bells", 3, 8, 12, "Bench at 30°. Lower until the dumbbells are level with your upper chest, then press up and in.", "Setting the bench too steep, which hands the work to your shoulders.", big),
  m("Push-up", "chest", "none", 3, 8, 20, "Hands just wider than your shoulders, body in one line. Chest to the floor, then push it away. Raise your hands to make it easier, your feet to make it harder.", "Hips sagging, or stopping halfway down.", big),
  m("Cable chest fly", "chest", "gym", 3, 10, 15, "Slight bend in the elbows, held there. Bring your hands together in front of your chest and let them open until you feel a stretch.", "Turning it into a press by bending the elbows."),
  m("Dumbbell bench press", "chest", "bells", 3, 8, 12, "As the barbell, with more room at the bottom. Stop when your elbows are just below the bench.", "Letting the dumbbells drift out over your face."),
  m("Decline push-up", "chest", "none", 3, 8, 15, "Feet on a step or a chair. Keep your ribs down and lower until your nose nearly touches.", "Arching the lower back once it gets hard."),

  m("Pull-up", "upper-back", "none", 3, 4, 10, "Start from a hang. Pull your elbows down to your ribs until your chin clears the bar, then lower for two seconds.", "Kicking, or never letting the arms straighten.", big),
  m("Lat pulldown", "upper-back", "gym", 3, 8, 12, "Lean back a little and stay there. Pull the bar to your collarbone, leading with the elbows.", "Swinging back to move more weight.", big),
  m("Barbell row", "upper-back", "gym", 3, 6, 10, "Hinge until your chest is near parallel with the floor, back flat. Pull to the navel and lower with control.", "Standing up a bit more on every rep.", big),
  m("One-arm dumbbell row", "upper-back", "bells", 3, 8, 12, "One hand on a bench. Pull the dumbbell to your hip, not your armpit, and let the shoulder blade slide forward at the bottom.", "Twisting the whole body to lift it.", big),
  m("Seated cable row", "upper-back", "gym", 3, 8, 12, "Chest tall. Pull to the stomach, squeeze the shoulder blades, then reach forward for a full stretch.", "Rocking back and forth."),
  m("Table row", "upper-back", "none", 3, 8, 15, "Lie under a sturdy table, hold the edge, body straight. Pull your chest to it.", "Letting the hips drop. Test that the table can take you first."),

  m("Overhead press", "deltoids", "gym", 3, 5, 8, "Bar on the front of the shoulders, glutes tight. Press straight up and move your head through once it passes.", "Leaning back until it becomes an incline press.", big),
  m("Dumbbell shoulder press", "deltoids", "bells", 3, 8, 12, "Start at ear height, elbows a little in front of you. Press up without banging them together.", "Cutting the bottom half off.", big),
  m("Lateral raise", "deltoids", "bells", 3, 12, 20, "Lean forward slightly. Raise your arms out to the side to shoulder height, leading with the elbows, and lower slowly.", "Going too heavy and heaving it up."),
  m("Face pull", "deltoids", "gym", 3, 12, 20, "Rope at head height. Pull it towards your eyes and finish with your knuckles pointing back.", "Turning it into a heavy row."),
  m("Rear delt fly", "deltoids", "bells", 3, 12, 20, "Bent over, back flat. Raise your arms out to the side with thumbs pointing at each other.", "Pinching the shoulder blades instead of moving the arms."),
  m("Pike shoulder push-up", "deltoids", "none", 3, 6, 12, "Hips high, body in an upside-down V. Lower the top of your head to the floor between your hands.", "Letting it flatten out into a normal push-up.", big),

  m("Barbell curl", "biceps", "gym", 3, 8, 12, "Elbows at your sides and still. Curl up, then take two seconds to lower.", "Swinging the hips to start each rep."),
  m("Incline dumbbell curl", "biceps", "bells", 3, 8, 12, "Sit back on a bench at 60°, arms hanging behind you. Curl without letting the elbows come forward.", "Setting the bench upright, which loses the stretch."),
  m("Hammer curl", "biceps", "bells", 3, 10, 15, "Palms facing each other all the way. This works the muscle under the biceps and the top of the forearm.", "Throwing the weight across your body."),
  m("Chin-up", "biceps", "none", 3, 4, 10, "Palms facing you, hands shoulder width. Pull until your chin clears the bar.", "Half reps from a bent-arm start.", big),
  m("Towel curl", "biceps", "none", 3, 10, 15, "Loop a towel under one foot. Curl against your own leg, pushing back hard enough that it is slow.", "Letting the leg do nothing."),

  m("Close-grip bench press", "triceps", "gym", 3, 6, 10, "Hands shoulder width, elbows tucked. Lower to the bottom of the chest.", "Gripping so narrow that the wrists bend.", big),
  m("Overhead triceps extension", "triceps", "bells", 3, 10, 15, "One dumbbell in both hands behind your head. Straighten the arms while the elbows stay pointed up. The stretch at the bottom matters most.", "Elbows flaring out wide."),
  m("Triceps pushdown", "triceps", "gym", 3, 10, 15, "Elbows pinned to your sides. Push down to straight, then come up until the forearms pass level.", "Leaning over it and using body weight."),
  m("Dip", "triceps", "none", 3, 5, 12, "Body upright for the triceps, leaning forward for the chest. Lower until the upper arm is level with the floor.", "Sinking lower than your shoulders are happy with.", big),
  m("Diamond triceps push-up", "triceps", "none", 3, 6, 15, "Thumbs and first fingers touching under the chest. Keep the elbows close.", "Letting the hips lead."),

  m("Wrist curl", "forearm", "bells", 3, 12, 20, "Forearm on your thigh, palm up. Let the weight roll to your fingers, then curl it back.", "Moving the elbow."),
  m("Reverse wrist curl", "forearm", "bells", 3, 12, 20, "The same with the palm down and about half the weight.", "Rushing it."),
  m("Farmer's walk", "forearm", "bells", 3, 30, 60, "Heavy in each hand, shoulders back. Walk in small steps and don't let the fingers open.", "Going light enough to chat.", held),
  m("Dead hang", "forearm", "none", 3, 20, 60, "Hang from a bar with straight arms and the shoulders gently pulled down.", "Dropping off suddenly instead of stepping down.", held),

  m("Barbell shrug", "trapezius", "gym", 3, 10, 15, "Stand tall. Lift the shoulders straight up to your ears, hold a second, lower.", "Rolling the shoulders round in circles."),
  m("Dumbbell shrug", "trapezius", "bells", 3, 10, 15, "As with the bar, with your palms facing in.", "Bending the arms to help."),
  m("Prone Y shrug", "trapezius", "none", 3, 10, 15, "Face down, arms overhead in a Y, thumbs up. Lift the arms by sliding the shoulder blades down.", "Lifting the chest instead."),

  m("Cable crunch", "abs", "gym", 3, 10, 15, "Kneel facing the cable with the rope beside your head. Curl your ribs to your hips.", "Sitting back and pulling with the arms."),
  m("Hanging leg raise", "abs", "none", 3, 6, 15, "Hang still. Bring the knees or the straight legs up by tipping your pelvis towards your ribs.", "Swinging."),
  m("Weighted crunch", "abs", "bells", 3, 10, 20, "Dumbbell held on your chest, lower back on the floor. Curl up a few inches and breathe out at the top.", "Pulling on the neck."),
  m("Plank", "abs", "none", 3, 30, 60, "Elbows under the shoulders. Squeeze your glutes and pull the elbows towards your toes.", "Holding it for minutes with a sagging back.", held),
  m("Dead bug", "abs", "none", 3, 8, 12, "On your back, arms and knees up. Lower the opposite arm and leg while the lower back stays flat on the floor.", "Letting the back arch as the leg goes out."),

  m("Cable wood chop", "obliques", "gym", 3, 10, 15, "Stand side on. Pull the handle across your body and turn from the ribs, hips mostly still.", "Doing it all with the arms."),
  m("Suitcase side bend", "obliques", "bells", 3, 12, 15, "One dumbbell. Lean towards it, then pull yourself upright with the other side.", "Holding one in each hand, which cancels out."),
  m("Side plank", "obliques", "none", 3, 20, 45, "Elbow under the shoulder, body in a line, hips high.", "Rolling forward.", held),
  m("Bicycle oblique crunch", "obliques", "none", 3, 12, 20, "Slowly take one shoulder towards the opposite knee, and straighten the other leg.", "Pedalling fast."),

  m("Back extension", "lower-back", "gym", 3, 10, 15, "Pad just below the hip bones. Lower with a flat back and come up to a straight line, no further.", "Over-arching at the top."),
  m("Deadlift", "lower-back", "gym", 3, 3, 6, "Bar over the middle of the foot. Take the slack out, chest up, push the floor away and keep the bar against your legs.", "Rounding the lower back, or jerking it off the floor.", big),
  m("Dumbbell deadlift", "lower-back", "bells", 3, 8, 12, "Dumbbells beside your feet. Hips back, flat back, stand up tall.", "Squatting it with an upright chest.", big),
  m("Superman hold", "lower-back", "none", 3, 20, 40, "Face down. Lift the arms, chest and legs a few inches and breathe.", "Looking up, which cramps the neck.", held),

  m("Hip thrust", "gluteal", "gym", 3, 8, 12, "Shoulder blades on a bench, bar over the hips on a pad. Push up until your body is flat, chin tucked, and hold a second.", "Arching the lower back to get higher.", big),
  m("Single-leg glute bridge", "gluteal", "none", 3, 8, 15, "On your back with one foot planted near your hip. Push through the heel and keep the hips level.", "Pushing through the toes."),
  m("Dumbbell glute bridge", "gluteal", "bells", 3, 10, 15, "Dumbbell across the hips, a towel under it. Squeeze for two seconds at the top.", "Racing through them."),
  m("Cable glute kickback", "gluteal", "gym", 3, 12, 15, "Strap on the ankle, lean forward a little. Push the leg straight back without turning the hip out.", "Swinging it."),

  m("Squat", "quadriceps", "gym", 3, 5, 8, "Bar on the upper back, feet about shoulder width. Sit down between your knees until the thighs are at least level, then drive up.", "Heels lifting, or knees falling inward.", big),
  m("Bulgarian split squat", "quadriceps", "bells", 3, 8, 12, "Back foot on a bench. Drop straight down until the front thigh is level. Hard, and worth it.", "Standing so close that the front heel lifts.", big),
  m("Leg press", "quadriceps", "gym", 3, 8, 15, "Feet in the middle of the plate. Lower until the knees are well bent and the hips are still on the pad.", "Locking the knees hard at the top, or a two-inch range."),
  m("Leg extension", "quadriceps", "gym", 3, 10, 15, "Sit back. Straighten the legs, pause, and take two seconds down.", "Kicking it up."),
  m("Goblet squat", "quadriceps", "bells", 3, 8, 15, "One dumbbell held at the chest. Elbows go inside the knees at the bottom.", "Folding forward.", big),
  m("Split squat", "quadriceps", "none", 3, 10, 20, "One foot well in front. Lower the back knee to just above the floor, body upright.", "Pushing off the back foot.", big),
  m("Wall sit", "quadriceps", "none", 3, 30, 60, "Back flat on a wall, thighs level with the floor.", "Resting your hands on your knees.", held),

  m("Romanian deadlift", "hamstring", "gym", 3, 6, 10, "Soft knees. Push your hips back with the bar on your thighs until the hamstrings are tight, then stand.", "Bending the knees more to get lower.", big),
  m("Dumbbell Romanian deadlift", "hamstring", "bells", 3, 8, 12, "The same with the dumbbells close to your legs.", "Reaching for the floor with a rounded back.", big),
  m("Seated leg curl", "hamstring", "gym", 3, 10, 15, "Lean forward slightly, which stretches the muscle more. Curl fully and come back slowly.", "Lifting the hips."),
  m("Sliding leg curl", "hamstring", "none", 3, 6, 12, "On your back, heels on a towel on a smooth floor. Hips up, slide the feet out and pull them back.", "Dropping the hips as you pull in."),
  m("Nordic hamstring lower", "hamstring", "none", 3, 3, 8, "Kneel with your ankles held down. Lower yourself forward as slowly as you can and catch yourself with your hands.", "Folding at the hips. Start with two or three: it makes you very sore."),

  m("Cable adduction", "adductors", "gym", 3, 12, 15, "Strap on the inside ankle. Bring the leg across the other, slowly both ways.", "Leaning away to help."),
  m("Dumbbell sumo squat", "adductors", "bells", 3, 10, 15, "Wide feet, toes turned out, dumbbell hanging between your legs. Knees track over toes.", "Knees caving in."),
  m("Copenhagen plank", "adductors", "none", 3, 10, 30, "Side plank with the top leg resting on a chair. Bend that knee to make it easier.", "Starting with straight legs before you are ready.", held),

  m("Standing calf raise", "calves", "gym", 3, 8, 15, "Ball of the foot on an edge. Drop the heel for a full stretch, pause, then rise as high as you can.", "Bouncing in the middle."),
  m("Dumbbell calf raise", "calves", "bells", 3, 10, 20, "One leg at a time on a step, dumbbell on the same side.", "Skipping the stretch at the bottom."),
  m("Single-leg calf raise", "calves", "none", 3, 10, 25, "On a stair, a hand on the wall for balance. All the way down, all the way up.", "Rolling onto the outside of the foot."),

  m("Wall tibialis raise", "tibialis", "none", 3, 15, 25, "Back against a wall, feet a step in front. Pull your toes up towards your shins.", "Standing so close that it does nothing."),
  m("Dumbbell tibialis raise", "tibialis", "bells", 3, 12, 20, "Sitting, a light dumbbell held between your feet. Pull the toes up.", "Too much weight, too soon."),

  m("Lying neck curl", "neck", "none", 3, 12, 20, "On your back, head off the end of a bed. Nod the chin in, then lift slowly. No weight for the first month.", "Jerking, or adding weight early. Stop if anything tingles."),
  m("Neck extension", "neck", "none", 3, 12, 20, "Face down, head off the end of a bed. Lift until your head is in line with your back.", "Tipping the head right back."),
];
export const movesFor = (muscle: Muscle, kit?: Kit): Move[] => MOVES.filter((x) => x.muscle === muscle && (!kit || canDo(x, kit)));
/** Somebody in a gym can do all of them; somebody with dumbbells has a floor as well. */
export const canDo = (x: Move, kit: Kit): boolean => kit === "gym" || x.kit === "none" || (kit === "bells" && x.kit === "bells");
export const moveNamed = (name: string): Move | undefined => MOVES.find((x) => x.name.toLowerCase() === name.toLowerCase());
export const sayReps = (x: Move): string => `${x.reps[0]} to ${x.reps[1]}${x.secs ? " s" : ""}`;
