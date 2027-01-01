import { musclesOf, MUSCLE_NAMES, type Muscle } from "@/core/health/lift";
import { DRILLS } from "./joints";
import { MOVES, type Kit } from "./moves";

/** Everything the picker can find. The ones in MOVES come with how to do them; these are names, a muscle and what you need. */
export interface Lifted { name: string; muscle: Muscle; kit: Kit; secs?: true }
const of = (muscle: Muscle, kit: Kit, names: string): Lifted[] => names.split(", ").map((name) => ({ name, muscle, kit }));
const EXTRA: Lifted[] = [
  ...of("chest", "gym", "Close-grip bench press, Decline bench press, Smith machine bench press, Smith machine incline press, Machine incline press, Decline cable fly, Low cable fly, Single-arm cable fly, Landmine press, Paused bench press"),
  ...of("chest", "bells", "Dumbbell pullover, Dumbbell squeeze press, Decline dumbbell press, Incline dumbbell fly"), ...of("chest", "none", "Wide push-up, Archer push-up, Weighted push-up, Clap push-up"),
  ...of("upper-back", "gym", "Pendlay row, T-bar row, Seal row, Meadows row, Smith machine row, Machine high row, Close-grip lat pulldown, Single-arm lat pulldown, Straight-arm pulldown, Neutral-grip pull-up, Weighted pull-up, Assisted pull-up, Rope pullover"),
  ...of("upper-back", "bells", "Chest-supported dumbbell row, Kroc row, Renegade row"), ...of("upper-back", "none", "Weighted chin-up, Muscle-up, Commando pull-up"),
  ...of("trapezius", "gym", "Barbell shrug, Smith machine shrug, Cable shrug, Rack pull, Upright row"), ...of("trapezius", "bells", "Dumbbell shrug, Farmer's carry, Prone Y raise"),
  ...of("deltoids", "gym", "Push press, Z press, Behind-the-neck press, Machine shoulder press, Smith machine shoulder press, Cable lateral raise, Machine lateral raise, Reverse pec deck, Cable rear delt fly, Plate front raise"),
  ...of("deltoids", "bells", "Seated dumbbell shoulder press, Single-arm dumbbell press, Dumbbell front raise, Leaning lateral raise, Bent-over lateral raise"), ...of("deltoids", "none", "Handstand push-up"),
  ...of("biceps", "gym", "Barbell curl, EZ-bar curl, Cable curl, Rope hammer curl, Machine preacher curl, Bayesian curl, Drag curl"), ...of("biceps", "bells", "Seated dumbbell curl, Spider curl, Zottman curl, Cross-body hammer curl"),
  ...of("triceps", "gym", "Rope pushdown, Straight-bar pushdown, Cable overhead triceps extension, EZ-bar skull crusher, Machine dip, Single-arm pushdown, JM press"), ...of("triceps", "bells", "Dumbbell skull crusher, Tate press, Triceps kickback"), ...of("triceps", "none", "Bench dip, Weighted dip"),
  ...of("forearm", "gym", "Barbell wrist curl, Reverse barbell curl, Behind-the-back wrist curl"), ...of("forearm", "bells", "Dumbbell wrist curl, Reverse dumbbell wrist curl, Plate pinch"),
  ...of("quadriceps", "gym", "Front squat, Paused squat, Box squat, Hack squat, Pendulum squat, Belt squat, Smith machine squat, Zercher squat, Single-leg leg press, Single-leg extension"), ...of("quadriceps", "bells", "Dumbbell squat, Dumbbell lunge, Heel-elevated goblet squat"), ...of("quadriceps", "none", "Pistol squat, Sissy squat, Jump squat, Reverse lunge"),
  ...of("hamstring", "gym", "Sumo deadlift, Stiff-leg deadlift, Trap-bar deadlift, Deficit deadlift, Lying leg curl, Standing leg curl, Glute-ham raise, Barbell good morning"), ...of("hamstring", "bells", "Dumbbell Romanian deadlift, Single-leg Romanian deadlift, Kettlebell swing"), ...of("hamstring", "none", "Sliding leg curl"),
  ...of("gluteal", "gym", "Barbell glute bridge, Machine hip thrust, Cable pull-through, Smith machine reverse lunge, Machine glute kickback"), ...of("gluteal", "bells", "Dumbbell hip thrust, Dumbbell step-up, Curtsy lunge"),
  ...of("calves", "gym", "Leg press calf raise, Smith machine calf raise, Donkey calf raise"), ...of("calves", "none", "Single-leg calf raise"),
  ...of("abs", "gym", "Decline crunch, Machine crunch, Ab wheel rollout, Pallof press"), ...of("abs", "none", "Sit-up, V-up, Toes to bar, Hanging knee raise, Mountain climber, Flutter kick, Dragon flag"),
  ...of("obliques", "gym", "Cable woodchop, Landmine twist"), ...of("obliques", "bells", "Dumbbell side bend"), ...of("lower-back", "none", "Superman"),
  ...([["Plank", "abs"], ["Side plank", "obliques"], ["Hollow hold", "abs"], ["Wall sit", "quadriceps"], ["Dead hang", "forearm"], ["L-sit", "abs"]] as const).map(([name, muscle]): Lifted => ({ name, muscle, kit: "none", secs: true })),
];
/** The joint work that can go into a workout: what is held or lifted, not what only moves. */
const JOINT: Lifted[] = DRILLS.filter((d) => d.sort !== "move").map((d) => ({ name: d.name, muscle: d.muscle, kit: d.kit?.includes("dumbbell") ? "bells" : "none", ...(d.secs ? { secs: true as const } : {}) }));
export const CATALOGUE: Lifted[] = [...MOVES.map((m): Lifted => ({ name: m.name, muscle: m.muscle, kit: m.kit, ...(m.secs ? { secs: true as const } : {}) })), ...[...EXTRA, ...JOINT].filter((e, i, all) => !MOVES.some((m) => m.name.toLowerCase() === e.name.toLowerCase()) && all.findIndex((x) => x.name.toLowerCase() === e.name.toLowerCase()) === i)].sort((a, b) => a.name.localeCompare(b.name));
const BY = new Map(CATALOGUE.map((l) => [l.name.toLowerCase(), l]));
export const liftNamed = (name: string): Lifted | undefined => BY.get(name.trim().toLowerCase());

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Every word said has to start a word of the name or of the muscle. Yours first. */
export function findLifts(said: string, muscle: Muscle | "", yours: string[] = []): (Lifted & { yours?: true })[] {
  const w = plain(said).split(" ").filter(Boolean), mine = yours.map((name): Lifted & { yours: true } => ({ kit: "gym", muscle: musclesOf(name).main[0] ?? "abs", ...liftNamed(name), name, yours: true })), had = new Set(yours.map((y) => y.toLowerCase()));
  return [...mine, ...CATALOGUE.filter((l) => !had.has(l.name.toLowerCase()))].filter((l) => (!muscle || l.muscle === muscle) && w.every((x) => plain(`${l.name} ${MUSCLE_NAMES[l.muscle]}`).split(" ").some((y) => y.startsWith(x))));
}
/** The muscle to write down with a set, only where the name alone would light up another one or none. */
export const muscleFor = (name: string, said?: Muscle): Muscle | undefined => { const m = said ?? liftNamed(name)?.muscle; return m && !musclesOf(name).main.includes(m) ? m : undefined; };
