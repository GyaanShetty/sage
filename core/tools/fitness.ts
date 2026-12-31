import { tool } from "ai";
import { z } from "zod";
import { sayFood, targetOf, total } from "@/core/fitness/food";
import { KITS, movesFor, sayReps } from "@/core/fitness/moves";
import { GUIDE, muscleFrom } from "@/core/fitness/muscles";
import { nextDay, nextSet, planOf, sayWeek, week } from "@/core/fitness/plan";
import { stretchesFor } from "@/core/fitness/stretch";
import { lifts, MUSCLE_NAMES } from "@/core/health/lift";

/** Training and food, from the same tables and the same plan as the Fitness page. */
export async function fitnessNow() {
  const [{ readFit }, { readGym }] = await Promise.all([import("@/core/fitness/store"), import("@/core/health/gym")]);
  const [fit, gym] = await Promise.all([readFit(), readGym()]);
  const days = planOf(fit.profile.setup), day = days[nextDay(days, gym.sessions, gym.today)], known = lifts(gym.sessions.filter((s) => s.day < gym.today));
  const ate = total(fit.food.find((d) => d.day === fit.today)?.items ?? []), t = targetOf({ ...fit.profile.facts, weightKg: fit.weight?.kg ?? fit.profile.facts.weightKg }, fit.year);
  return {
    week: sayWeek(gym.sessions, gym.today),
    setsThisWeek: week(gym.sessions, gym.today).map((w) => `${MUSCLE_NAMES[w.muscle]}: ${Math.round(w.sets * 10) / 10} of ${w.want[0]} to ${w.want[1]}`),
    today: { name: day.name, lifts: day.slots.map((s) => { const n = nextSet(s, known); return `${s.move.name}, ${s.sets} sets of ${sayReps({ ...s.move, reps: s.reps })}${n.kg ? `, start at ${n.kg} kg` : ""}. ${n.why}`; }) },
    eatenToday: ate, target: t ? { kcal: t.kcal, proteinG: t.protein, note: t.note } : null, eats: { veg: "vegetarian", egg: "vegetarian and eggs", all: "everything" }[fit.profile.eats],
  };
}

export const fitnessTools = {
  fitness_status: tool({
    description: "What to train today and why, sets done this week for each muscle against what it wants, and today's food against the target. Use for 'what should I train', 'which muscles am I leaving out', 'have I eaten enough protein', 'what should I eat'.",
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
  muscle_guide: tool({
    description: "How to build one muscle: what it does, the best exercises with sets and reps, the usual mistake, and how to stretch it. Use for 'how do I grow my chest', 'exercises for back with dumbbells'.",
    inputSchema: z.object({ muscle: z.string().max(40), kit: z.enum(["gym", "bells", "none"]).optional().describe(KITS.map(([k, n]) => `${k}: ${n}`).join(", ")) }),
    execute: async ({ muscle, kit }) => {
      const m = muscleFrom(muscle); if (!m) return { ok: false, error: `No muscle called ${muscle}` };
      const g = GUIDE[m];
      return { ok: true, muscle: g.name, does: g.does, howToBuild: g.build, mistake: g.miss, setsAWeek: g.week.join(" to "), exercises: movesFor(m, kit).slice(0, 5).map((x) => `${x.name}, ${x.sets} sets of ${sayReps(x)}. ${x.how}`), stretches: stretchesFor(m).slice(0, 3).map((s) => `${s.name}, ${s.secs} seconds. ${s.how}`), page: `/fitness?muscle=${m}` };
    },
  }),
};
