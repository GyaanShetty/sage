/**
 * The drawings: each is a rule with one thing to change. They show the shape
 * of an idea. Where the numbers are made up for that, `made` says so.
 */
export type Figure = "bayes" | "loss" | "scurve" | "breakeven" | "compound" | "demand" | "recover" | "forget" | "pareto" | "queue" | "diminish";
export interface Plot {
  title: string; x: string; y: string; /** The ends of the axis across, in words. */ ends: [string, string];
  knob: { name: string; min: number; max: number; step: number; start: number; say: (v: number) => string };
  /** Lines over 0 to 1 across. The first is the one to look at. `lo`/`hi` fix the axis so that a change shows. */
  lines: { name: string; f: (x: number, k: number) => number; quiet?: boolean }[]; lo: number; hi: number | ((k: number) => number);
  /** A point worth marking, across from 0 to 1. */ mark?: (k: number) => number | null;
  said: (k: number) => string; made?: boolean;
}
const clip = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), inr = (v: number) => `₹${Math.round(v).toLocaleString("en-IN")}`, pc = (v: number) => `${Math.round(v * 100)}%`;
/** Out of those who test positive, how many have it. */
export const posterior = (rate: number, right: number): number => { const t = rate * right, f = (1 - rate) * (1 - right); return t + f ? t / (t + f) : 0; };
export const grown = (sum: number, rate: number, years: number): number => sum * (1 + rate) ** years;
/** 1 is even. At 8 of 10 the biggest fifth brings four fifths. */
const tilt = (k: number) => 0.1386 ** (k / 8);
/** How steep forgetting still is after n returns. */
const hold = (n: number) => 1.6 * 2.3 ** n;
/** What you can do on a day, if you train every `gap` days. A session done tired builds less. */
const training = (x: number, gap: number) => {
  const day = x * 28; let built = 0, tired = 0, at = 0;
  const wait = (to: number) => { const t = to - at; built *= Math.exp(-t / 12); tired *= Math.exp(-t / 1.7); at = to; };
  for (let d = 1; d <= day; d += gap) { wait(d); built += 0.075 * Math.max(0, 1 - tired * 5); tired += 0.11; }
  wait(day); return 1 + built - tired;
};

export const FIGURES: Record<Figure, Plot> = {
  compound: { title: "₹1 lakh left alone", x: "Years", y: "Worth", ends: ["Today", "30 years"], knob: { name: "Growth each year", min: 2, max: 15, step: 1, start: 10, say: (v) => `${v}%` }, lo: 0, hi: (k) => Math.max(8e5, grown(1e5, k / 100, 30)),
    lines: [{ name: "Growth on growth", f: (x, k) => grown(1e5, k / 100, x * 30) }, { name: "The same each year", quiet: true, f: (x, k) => 1e5 * (1 + (k / 100) * x * 30) }], said: (k) => `${inr(grown(1e5, k / 100, 10))} after 10 years and ${inr(grown(1e5, k / 100, 30))} after 30. Without growth on growth it would be ${inr(1e5 * (1 + 0.3 * k))}.` },
  forget: { title: "What is left of it", x: "Days", y: "Remembered", ends: ["Learned", "30 days"], knob: { name: "Times you came back to it", min: 0, max: 4, step: 1, start: 0, say: String }, lo: 0, hi: 1, made: true,
    lines: [{ name: "With those returns", f: (x, k) => { const d = x * 30, at = [1, 4, 10, 20].slice(0, k).filter((a) => a <= d); return Math.exp(-(d - (at.at(-1) ?? 0)) / hold(at.length)); } }, { name: "Read once", quiet: true, f: (x) => Math.exp(-(x * 30) / hold(0)) }],
    said: (k) => k ? `Seen again on day ${[1, 4, 10, 20].slice(0, k).join(", ")}. Each time it falls more slowly than before.` : "Read once and never again. Most of it goes in the first few days." },
  loss: { title: "How a result feels", x: "Lose or gain", y: "Feeling", ends: ["Lose ₹1,000", "Gain ₹1,000"], knob: { name: "Losses weigh", min: 1, max: 3, step: 0.25, start: 2, say: (v) => `${v}×` }, lo: -3, hi: 1.4, mark: () => 0.5, made: true,
    lines: [{ name: "Feeling", f: (x, k) => { const v = x * 2 - 1; return v >= 0 ? v ** 0.88 : -k * (-v) ** 0.88; } }], said: (k) => k === 1 ? "Losses and gains weigh the same. Few people are like this." : `Losing ₹1,000 feels about as strong as gaining ${inr(1000 * k ** (1 / 0.88))}.` },
  bayes: { title: "You tested positive. Do you have it?", x: "How common it is", y: "Chance you have it", ends: ["Nobody", "Half of people"], knob: { name: "The test is right", min: 80, max: 99, step: 1, start: 95, say: (v) => `${v}%` }, lo: 0, hi: 1, mark: () => 0.02,
    lines: [{ name: "Chance you have it", f: (x, k) => posterior(x / 2, k / 100) }], said: (k) => `If 1 in 100 people have it, a positive test means a ${pc(posterior(0.01, k / 100))} chance that you do.` },
  scurve: { title: "How many join", x: "Time", y: "Share who use it", ends: ["Start", "Later"], knob: { name: "Worth of each friend who joins", min: 1, max: 10, step: 1, start: 6, say: (v) => `${v} of 10` }, lo: 0, hi: 1, made: true,
    lines: [{ name: "Users", f: (x, k) => 1 / (1 + Math.exp(-(k * 1.9) * (x - 0.95 + k * 0.055))) }], said: (k) => k < 4 ? "Friends hardly matter, so it creeps up and never takes off." : "Slow, then sudden, then full. It looks like failure right up to the bend." },
  breakeven: { title: "Tiffins sold in a month", x: "Tiffins", y: "Profit", ends: ["None", "1,000"], knob: { name: "Left over from each", min: 5, max: 60, step: 5, start: 25, say: inr }, lo: -16000, hi: 46000, mark: (k) => (15000 / k <= 1000 ? 15000 / k / 1000 : null),
    lines: [{ name: "Profit", f: (x, k) => x * 1000 * k - 15000 }, { name: "Nothing made or lost", quiet: true, f: () => 0 }], said: (k) => 15000 / k <= 1000 ? `With ₹15,000 of rent and wages you need ${Math.ceil(15000 / k)} a month before you make a rupee.` : `You would need ${Math.ceil(15000 / k).toLocaleString("en-IN")} a month to cover ₹15,000 of rent and wages. That is off this chart.` },
  demand: { title: "Where the price settles", x: "How much is sold", y: "Price", ends: ["Little", "A lot"], knob: { name: "How much people want it", min: -3, max: 3, step: 1, start: 0, say: (v) => v === 0 ? "As usual" : v > 0 ? `${v} up` : `${-v} down` }, lo: 0, hi: 1, mark: (k) => 0.5 + k * 0.06, made: true,
    lines: [{ name: "What buyers will pay", f: (x, k) => clip(0.95 - 0.9 * x + k * 0.108, -1, 2) }, { name: "What sellers need", quiet: true, f: (x) => 0.05 + 0.9 * x }], said: (k) => k === 0 ? "They cross at one price. Above it things go unsold, and below it there isn't enough." : k > 0 ? "People want more of it, so the price goes up, and a little more gets made." : "People want less of it, so the price falls, and some sellers stop." },
  recover: { title: "Four weeks of training", x: "Days", y: "What you can do", ends: ["Day 0", "Day 28"], knob: { name: "Days between sessions", min: 1, max: 10, step: 1, start: 3, say: (v) => v === 1 ? "Every day" : `${v} days` }, lo: 0.7, hi: 1.25, made: true,
    lines: [{ name: "What you can do", f: training }, { name: "Where you began", quiet: true, f: () => 1 }], said: (k) => k <= 1 ? "No time to come back up, so each session starts from a hole." : k <= 4 ? "Each session starts a little higher than the last." : "By the next session most of the gain has faded." },
  pareto: { title: "Who brings in the result", x: "Causes, biggest first", y: "Share of the result", ends: ["None", "All of them"], knob: { name: "How uneven it is", min: 0, max: 10, step: 1, start: 8, say: (v) => v === 0 ? "All equal" : `${v} of 10` }, lo: 0, hi: 1, mark: () => 0.2,
    lines: [{ name: "Share of the result", f: (x, k) => x ** tilt(k) }, { name: "If all were equal", quiet: true, f: (x) => x }], said: (k) => `The biggest fifth brings in ${pc(0.2 ** tilt(k))} of it.` },
  queue: { title: "How long things wait", x: "How busy the step is", y: "Wait", ends: ["Idle", "Always busy"], knob: { name: "Busy", min: 10, max: 95, step: 5, start: 80, say: (v) => `${v}%` }, lo: 0, hi: 20, mark: (k) => k / 100,
    lines: [{ name: "Wait", f: (x) => Math.min(24, x / Math.max(1e-6, 1 - x)) }], said: (k) => { const w = k / (100 - k); return `At ${k}% busy, a job waits about ${w < 1 ? w.toFixed(1) : Math.round(w * 10) / 10} times as long as it takes to do.`; } },
  diminish: { title: "What the next hour gives you", x: "Hours spent", y: "Result", ends: ["0", "10 hours"], knob: { name: "Hours so far", min: 0, max: 9, step: 1, start: 2, say: String }, lo: 0, hi: 1, mark: (k) => k / 10, made: true,
    lines: [{ name: "Result", f: (x) => 1 - Math.exp(-3.2 * x) }], said: (k) => `The next hour takes you from ${pc(1 - Math.exp(-0.32 * k))} to ${pc(1 - Math.exp(-0.32 * (k + 1)))}.` },
};
