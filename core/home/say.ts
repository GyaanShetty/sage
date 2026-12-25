/**
 * The day in one or two sentences.
 *
 * A dashboard of numbers leaves the reader to work out whether today is a bad
 * one. This says it: what is late, what is due, what is next. Written from
 * counts rather than by a model, so it is instant, free and never wrong about
 * the arithmetic.
 */
export interface Day {
  hour: number;
  overdue: number;
  dueToday: number;
  /** Titles, when there is exactly one and naming it beats counting it. */
  overdueTitle?: string;
  dueTitle?: string;
  /** Null when the calendar could not be read. */
  next: { title: string; inMin: number } | null | undefined;
  eventsLeft: number;
}

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"];
export const inWords = (n: number): string => WORDS[n] ?? String(n);
const things = (n: number) => `${inWords(n)} task${n === 1 ? "" : "s"}`;

export function greeting(hour: number): string {
  if (hour < 5) return "Still up";
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export function sayTasks(d: Day): string {
  const short = (t?: string) => (t && t.length <= 44 ? t.replace(/[.\s]+$/, "") : undefined);
  if (d.overdue && d.dueToday) return `${things(d.overdue)} ${d.overdue === 1 ? "is" : "are"} late and ${inWords(d.dueToday).toLowerCase()} more ${d.dueToday === 1 ? "is" : "are"} due today.`;
  if (d.overdue === 1 && short(d.overdueTitle)) return `${short(d.overdueTitle)} is late.`;
  if (d.overdue) return `${things(d.overdue)} ${d.overdue === 1 ? "is" : "are"} late.`;
  if (d.dueToday === 1 && short(d.dueTitle)) return `${short(d.dueTitle)} is due today.`;
  if (d.dueToday) return `${things(d.dueToday)} due today.`;
  return d.hour >= 18 ? "Nothing left for today." : "Nothing due today.";
}

export function sayNext(d: Day): string {
  if (d.next === undefined) return "";
  if (d.next === null) return "The calendar is clear.";
  const { title, inMin } = d.next;
  if (inMin <= 0) return `${title} is on now.`;
  if (inMin < 60) return `${title} in ${inMin} minute${inMin === 1 ? "" : "s"}.`;
  const h = Math.round(inMin / 60);
  return h <= 14 ? `${title} in ${h === 1 ? "an hour" : `${h} hours`}.` : `Next up is ${title}.`;
}
