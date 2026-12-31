import { openTasks } from "@/core/tasks/open";
import { nextDay, planOf } from "@/core/fitness/plan";
import { readProfile } from "@/core/fitness/store";
import { readRoutines } from "@/core/fitness/routine-store";
import { weekday } from "@/core/fitness/routines";
import { readGym } from "@/core/health/gym";
import { readNow } from "@/core/health/now";
import { tzDay } from "@/lib/config";

/** What a widget or the browser extension shows, and nothing more than that. */
export interface Glance {
  at: string; steps: number | null; stepsGoal: number; active: number; burned: number | null; eaten: number; water: number; waterGoal: number; cups: number[];
  workout: { name: string; done: boolean; sets: number }; tasks: { title: string; due: string | null; late: boolean }[]; open: number;
}
export async function glance(): Promise<Glance> {
  const [n, gym, profile, mine, tasks] = await Promise.all([readNow(1), readGym(), readProfile(), readRoutines(), openTasks()]);
  const did = gym.sessions.filter((s) => s.day === n.today), sets = did.reduce((a, s) => a + s.exercises.reduce((b, e) => b + e.sets, 0), 0), planned = mine.list.find((r) => r.id === mine.week[weekday(n.today)]);
  // With a week of your own laid out, an empty day in it is a day off.
  const days = planOf(profile.setup), name = did[0]?.title ?? planned?.name ?? (mine.week.some(Boolean) ? "Rest day" : days[nextDay(days, gym.sessions, gym.today)].name);
  const due = tasks.filter((t) => t.dueAt && tzDay(t.dueAt) <= n.today).sort((a, b) => a.dueAt!.localeCompare(b.dueAt!)), list = [...due, ...tasks.filter((t) => !due.includes(t))].slice(0, 4);
  return {
    at: new Date().toISOString(), steps: n.steps, stepsGoal: n.goals.steps, active: n.burn.active, burned: n.burn.total, eaten: n.eaten.kcal, water: n.water.ml, waterGoal: n.water.goal, cups: n.water.set.cups,
    workout: { name, done: sets > 0, sets }, tasks: list.map((t) => ({ title: t.title, due: t.dueAt ? tzDay(t.dueAt) : null, late: !!t.dueAt && tzDay(t.dueAt) < n.today })), open: tasks.length,
  };
}
