import { tool } from "ai";
import { z } from "zod";
import { sayFood, targetOf, total } from "@/core/fitness/food";
import { KITS, movesFor, sayReps } from "@/core/fitness/moves";
import { GUIDE, muscleFrom } from "@/core/fitness/muscles";
import { nextDay, nextSet, planOf, sayWeek, week } from "@/core/fitness/plan";
import { CATALOGUE, findLifts, liftNamed } from "@/core/fitness/catalogue";
import { DAY_NAMES, itemOf, sayRoutine, type Item } from "@/core/fitness/routines";
import { drillAt, jointAt, jointFrom, lastOf, LEVELS, minutesOf, noteOf, readyOf, sayDrill, sayTempo } from "@/core/fitness/joints";
import { stretchesFor } from "@/core/fitness/stretch";
import { lifts, MUSCLE_NAMES } from "@/core/health/lift";

/** Training and food, from the same tables and the same plan as the Fitness page. */
export async function fitnessNow() {
  const [{ readFit }, { readGym }, { readNow }, { readRoutines }] = await Promise.all([import("@/core/fitness/store"), import("@/core/health/gym"), import("@/core/health/now"), import("@/core/fitness/routine-store")]);
  const [fit, gym, now, mine] = await Promise.all([readFit(), readGym(), readNow(7), readRoutines()]);
  const days = planOf(fit.profile.setup), day = days[nextDay(days, gym.sessions, gym.today)], known = lifts(gym.sessions.filter((s) => s.day < gym.today));
  const ate = total(fit.food.find((d) => d.day === fit.today)?.items ?? []), t = targetOf({ ...fit.profile.facts, weightKg: fit.weight?.kg ?? fit.profile.facts.weightKg }, fit.year);
  return {
    week: sayWeek(gym.sessions, gym.today),
    setsThisWeek: week(gym.sessions, gym.today).map((w) => `${MUSCLE_NAMES[w.muscle]}: ${Math.round(w.sets * 10) / 10} of ${w.want[0]} to ${w.want[1]}`),
    today: { name: day.name, lifts: day.slots.map((s) => { const n = nextSet(s, known); return `${s.move.name}, ${s.sets} sets of ${sayReps({ ...s.move, reps: s.reps })}${n.kg ? `, start at ${n.kg} kg` : ""}. ${n.why}`; }) },
    myRoutines: mine.list.map((r) => ({ name: r.name, lifts: sayRoutine(r), days: DAY_NAMES.filter((_, i) => mine.week[i] === r.id) })),
    steps: { today: now.steps, goal: now.goals.steps }, caloriesBurned: { soFarToday: now.burn.total, active: now.burn.active, atRest: now.burn.rest, ...(now.burn.total === null ? { missing: now.needs } : {}), note: "an estimate" },
    water: { ml: now.water.ml, goalMl: now.water.goal }, byDay: now.days.map((d) => ({ day: d.day, steps: d.steps, waterMl: d.waterMl, burned: d.total })),
    eatenToday: ate, target: t ? { kcal: t.kcal, proteinG: t.protein, note: t.note } : null, eats: { veg: "vegetarian", egg: "vegetarian and eggs", all: "everything" }[fit.profile.eats],
  };
}

export const fitnessTools = {
  fitness_status: tool({
    description: "Steps, calories burned, water, their own routines, what to train today and why, sets done this week for each muscle against what it wants, and today's food against the target. Use for 'what should I train', 'which muscles am I leaving out', 'have I eaten enough protein', 'what should I eat', 'how many calories did I burn', 'how much water have I had'.",
    inputSchema: z.object({}),
    execute: async () => { try { return { ok: true, ...(await fitnessNow()), page: "/fitness" }; } catch (e) { return { ok: false, error: (e as Error).message }; } },
  }),
  log_food: tool({
    description: "Write down something the user says they ate or drank today, in their words with amounts: '2 roti, dal and 100 g paneer'. Calories and protein are worked out for you, so never state your own.",
    inputSchema: z.object({ text: z.string().min(2).max(400) }),
    execute: async ({ text }) => {
      try {
        const { eat } = await import("@/core/fitness/store"), r = await eat(text), sum = total(r.added), all = total(r.items);
        if (!r.added.length) return { ok: false, error: `Couldn't work out ${r.missed.join(", ")}` };
        return { ok: true, id: r.id, logged: r.added.map(sayFood).join(", "), kcal: sum.kcal, protein: sum.protein, todayKcal: all.kcal, todayProtein: all.protein, notRead: r.missed };
      } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }),
  log_water: tool({
    description: "Write down water the user says they just drank, in millilitres. A glass is 250, a bottle 500 unless they say otherwise.",
    inputSchema: z.object({ ml: z.number().int().min(30).max(3000) }),
    execute: async ({ ml }) => {
      try { const { drink, readNow } = await import("@/core/health/now"), id = await drink(ml), { water } = await readNow(1); return { ok: true, id, ml, todayMl: water.ml, goalMl: water.goal }; } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }),
  make_routine: tool({
    description: "Save a gym routine of the user's own, with its lifts, sets, reps, weights and rests. Use when they ask you to make, write or save a workout or routine. Leave kg out unless they gave it. Use ordinary lift names such as 'Barbell bench press'. For several days make one routine per day.",
    inputSchema: z.object({ name: z.string().min(1).max(60), lifts: z.array(z.object({ name: z.string().min(2).max(60), sets: z.number().int().min(1).max(12), reps: z.number().int().min(1).max(200).optional().describe("seconds, for a hold"), kg: z.number().min(0).max(600).optional(), restSecs: z.number().int().min(0).max(900).optional() })).min(1).max(20) }),
    execute: async ({ name, lifts: list }) => {
      try {
        const { addRoutine } = await import("@/core/fitness/routine-store");
        const items = list.map((l): Item => { const near = findLifts(l.name, ""), known = liftNamed(l.name) ?? (near.length === 1 ? near[0] : undefined), i = itemOf(known?.name ?? l.name); return { ...i, rest: l.restSecs ?? 120, sets: Array.from({ length: l.sets }, () => ({ kg: l.kg ?? null, reps: l.reps ?? null })) }; });
        const r = await addRoutine(name, items);
        return { ok: true, id: r.id, name: r.name, lifts: sayRoutine(r), page: "/fitness?see=gym", notInTheList: r.items.filter((i) => !CATALOGUE.some((c) => c.name === i.lift)).map((i) => i.lift) };
      } catch (e) { return { ok: false, error: (e as Error).message }; }
    },
  }),
  muscle_guide: tool({
    description: "How to build one muscle: what it does, the best exercises with sets and reps, the usual mistake, and how to stretch it. Use for 'how do I grow my chest', 'exercises for back with dumbbells'.",
    inputSchema: z.object({ muscle: z.string().max(40), kit: z.enum(["gym", "bells", "none"]).optional().describe(KITS.map(([k, n]) => `${k}: ${n}`).join(", ")) }),
    execute: async ({ muscle, kit }) => {
      const m = muscleFrom(muscle); if (!m) return { ok: false, error: `No muscle called ${muscle}` };
      const g = GUIDE[m];
      return { ok: true, muscle: g.name, does: g.does, howToBuild: g.build, mistake: g.miss, setsAWeek: g.week.join(" to "), exercises: movesFor(m, kit).slice(0, 5).map((x) => `${x.name}, ${x.sets} sets of ${sayReps(x)}. ${x.how}`), stretches: stretchesFor(m).slice(0, 3).map((s) => `${s.name}, ${s.secs} seconds. ${s.how}`), page: `/fitness?muscle=${m}` };
    },
  }),
  joint_guide: tool({
    description: "How to train one joint and its tendons: ankle and Achilles, knee, hip, lower back, neck, shoulder, elbow, or wrist and fingers. Gives the Start, Load and Spring sets, a check to try, and whether it is rested enough to load today. Use for 'strengthen my ankles', 'my Achilles', 'tendon training', 'stiff wrists', 'bulletproof my knees'. It is training advice, not a diagnosis: for an injury say to see a physiotherapist.",
    inputSchema: z.object({ joint: z.string().max(40) }),
    execute: async ({ joint }) => {
      const id = jointFrom(joint), j = id && jointAt(id); if (!j) return { ok: false, error: `No joint called ${joint}` };
      const gym = await import("@/core/health/gym").then((m) => m.readGym()).catch(() => null), last = gym && lastOf(gym.sessions, j.id);
      return { ok: true, joint: j.name, tendons: j.cords, does: j.does, check: `${j.test} ${j.good}`, now: gym ? readyOf(last, gym.today).say : "Could not read what was done before", sets: LEVELS.filter(([l]) => j.sets[l]).map(([l, name]) => ({ name, logsAs: noteOf(j, l), minutes: minutesOf(j.sets[l]!), exercises: j.sets[l]!.map(drillAt).map((d) => `${d.name}, ${sayDrill(d)}${d.tempo ? ` (${sayTempo(d)})` : ""}. ${d.how} Harder: ${d.next}`) })), page: `/fitness?joint=${j.id}` };
    },
  }),
};
