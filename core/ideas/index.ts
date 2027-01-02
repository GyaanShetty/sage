import { tzDay } from "@/lib/config";
import { IDEAS as FIRST } from "./list";
import { MORE } from "./more";
import type { Figure } from "./figures";

/** Mental models and concepts: what they are, how one is practised, and when it counts as known. */

export const SUBJECTS = {
  think: { name: "Thinking", says: "Deciding well when you aren't sure" },
  argue: { name: "Arguments", says: "Spotting a bad one, your own first" },
  mind: { name: "Psychology", says: "How minds go wrong, yours included" },
  business: { name: "Business", says: "Why some companies last" },
  money: { name: "Money", says: "What it does when you aren't looking" },
  economy: { name: "Economics", says: "Why people trade, hoard and queue" },
  numbers: { name: "Numbers", says: "Chance, averages and being fooled by both" },
  systems: { name: "Systems", says: "Loops, limits and delays" },
  science: { name: "Science", says: "Borrowed from physics, chemistry and biology" },
  strategy: { name: "Strategy", says: "When other people are also choosing" },
  living: { name: "Philosophy", says: "How to live, and what's fair" },
  tech: { name: "Computing", says: "Building things that keep working" },
  design: { name: "Design and story", says: "Making it clear, and making it land" },
  body: { name: "Fitness", says: "What makes a body change" },
  learn: { name: "Learning", says: "Making things stick" },
  people: { name: "People", says: "Persuading, dealing, working together" },
} as const;
export type Subject = keyof typeof SUBJECTS;
export const subjects = Object.keys(SUBJECTS) as Subject[];

export type Grade = "studied" | "disputed" | "tool" | "unchecked";
export interface Idea {
  id: string; name: string; d: Subject; gist: string; how: string; eg: string; use: string; trap: string;
  /** A small story that this idea explains. */ ask: string;
  rel: string[]; fig?: Figure; ev: { grade: Grade; note?: string; ref?: string; doi?: string };
}
export const IDEAS: Idea[] = [...FIRST, ...MORE];
export const GRADES: Record<Grade, { name: string; says: string }> = {
  studied: { name: "Well supported", says: "Research backs it." },
  disputed: { name: "Disputed", says: "The popular version is stronger than the evidence." },
  tool: { name: "A way of looking", says: "Useful or not, rather than true or false." },
  unchecked: { name: "Written by Gemini", says: "Nobody has checked this one. Look it up before you lean on it." },
};

const BY = new Map(IDEAS.map((i) => [i.id, i]));
export const ideaBy = (id: string, own: Idea[] = []): Idea | undefined => BY.get(id) ?? own.find((i) => i.id === id);
/** Where an idea is, for a link from a card or a note. */
export const placeOf = (id: string): string => `/ideas?i=${encodeURIComponent(id)}`;

export interface Path { id: string; name: string; says: string; ids: string[] }
/** Short courses: a few ideas in an order that makes sense. */
export const PATHS: Path[] = [
  { id: "decide", name: "Decide better", says: "For a choice you keep putting off", ids: ["reversible", "opportunity-cost", "expected-value", "base-rates", "inversion", "premortem", "margin-of-safety"] },
  { id: "fooled", name: "Stop fooling yourself", says: "The mistakes that feel like being right", ids: ["confirmation-bias", "availability", "survivorship", "sunk-cost", "dunning-kruger", "regression-mean"] },
  { id: "build", name: "Start something", says: "From a hunch to one that pays", ids: ["jobs-to-be-done", "mvp", "unit-economics", "fixed-variable", "network-effects", "moat"] },
  { id: "strong", name: "Get stronger", says: "The few things that do most of it", ids: ["progressive-overload", "training-volume", "near-failure", "protein", "recovery", "daily-steps"] },
  { id: "study", name: "Study less, keep more", says: "For this semester", ids: ["testing-effect", "spacing", "interleaving", "feynman", "deliberate-practice", "implementation-intentions"] },
  { id: "persuade", name: "Work with people", says: "Ask, answer and agree", ids: ["incentives", "framing", "anchoring", "batna", "steelman", "bystander"] },
  { id: "debate", name: "Win an honest argument", says: "Spot the trick, and don't use it", ids: ["straw-man", "false-dilemma", "motte-bailey", "burden-of-proof", "ad-hominem", "moving-goalposts", "charity-principle"] },
  { id: "news", name: "Read the news", says: "Numbers that are true and misleading", ids: ["denominator", "relative-absolute", "correlation-causation", "averages-lie", "sampling-bias", "significant", "p-hacking"] },
  { id: "myths", name: "Things that aren't so", says: "Famous, repeated, and shaky", ids: ["learning-styles", "habit-days", "power-posing", "prison-experiment", "backfire", "spot-reduction", "protein-timing", "marshmallow"] },
  { id: "rupees", name: "Your first salary", says: "What to do with it, in order", ids: ["emergency-fund", "pay-yourself-first", "credit-card-trap", "human-capital", "insurance", "fees", "index-investing", "lifestyle-creep"] },
  { id: "rivals", name: "Play the long game", says: "When the other side is thinking too", ids: ["prisoners-dilemma", "repeated-games", "nash", "zero-sum", "costly-signal", "concentration", "asymmetric-warfare"] },
  { id: "calm", name: "Live with it better", says: "Old answers that still work", ids: ["dichotomy-control", "negative-visualisation", "golden-mean", "middle-way", "memento-mori", "veil-of-ignorance", "paradox-hedonism"] },
];

/* ── what you know ──────────────────────────────────────────────────────── */

export interface State { /** When it was first read. */ read?: string; /** Right answers in a row, each on its own day. */ right: number; /** The day it was last answered. */ day?: string; card?: boolean; note?: string }
export type Level = "new" | "read" | "known";
/** Known is right on two different days. Once could be a guess. */
export const levelOf = (s?: State): Level => (!s ? "new" : s.right >= 2 ? "known" : s.read || s.day ? "read" : "new");
export function answered(s: State | undefined, right: boolean, day = tzDay()): State {
  const was: State = s ?? { right: 0 };
  if (!right) return { ...was, right: 0, day };
  return { ...was, right: was.day === day && was.right > 0 ? was.right : was.right + 1, day };
}
export type States = Record<string, State>;

const mix = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; };
const shuffled = <T>(list: T[], seed: string, key: (x: T) => string): T[] => [...list].sort((a, b) => mix(seed + key(a)) - mix(seed + key(b)));

/** What each idea is joined to, from either end. */
const JOINED = new Map<string, Set<string>>(IDEAS.map((i) => [i.id, new Set(i.rel)]));
for (const i of IDEAS) for (const r of i.rel) JOINED.get(r)?.add(i.id);

/** One for the day, the same all day on every device, from those not read before today. */
export function ofTheDay(states: States, day = tzDay()): Idea {
  const old = IDEAS.filter((i) => { const r = states[i.id]?.read; return !r || tzDay(new Date(r)) === day; });
  return shuffled(old.length ? old : IDEAS, day, (i) => i.id)[0];
}

export interface Question { idea: Idea; options: Idea[] }
/**
 * A round of stories to put a name to. What you have read and don't know yet
 * comes first, then what you knew a while ago, then new ones.
 */
export function round(states: States, seed: string, n = 6, from: Idea[] = IDEAS, day = tzDay()): Question[] {
  const ago = (s?: State) => (s?.day ? Math.round((Date.parse(day) - Date.parse(s.day)) / 864e5) : 999);
  const rank = (i: Idea) => { const s = states[i.id], l = levelOf(s); return s?.day === day && s.right > 0 ? 4 : l === "read" ? 0 : l === "known" ? (ago(s) >= 14 ? 1 : 3) : 2; };
  return shuffled(from, seed, (i) => i.id).sort((a, b) => rank(a) - rank(b)).slice(0, n).map((idea) => {
    // Its neighbours could be argued for, so they aren't offered as wrong answers.
    // With hundreds to draw from, their neighbours are left out as well.
    const next = [...(JOINED.get(idea.id) ?? [])], near = new Set([idea.id, ...next, ...next.flatMap((x) => [...(JOINED.get(x) ?? [])])]);
    const others = shuffled(IDEAS.filter((i) => !near.has(i.id)), seed + idea.id, (i) => i.id), same = others.filter((i) => i.d === idea.d).slice(0, 2);
    const wrong = [...same, ...others.filter((i) => !same.includes(i))].slice(0, 3);
    return { idea, options: shuffled([idea, ...wrong], `${seed}?${idea.id}`, (i) => i.id) };
  });
}

/** Everything that has all the words, those with them in the name first. */
export function find(q: string, all: Idea[]): Idea[] {
  const flat = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, ""), want = flat(q).split(/\s+/).filter(Boolean);
  if (!want.length) return all;
  const hits = all.map((i) => { const name = flat(i.name), rest = flat(`${i.gist} ${i.how} ${i.eg} ${i.use} ${SUBJECTS[i.d].name}`); return { i, s: want.every((w) => name.includes(w)) ? 2 : want.every((w) => name.includes(w) || rest.includes(w)) ? 1 : 0 }; });
  return hits.filter((h) => h.s).sort((a, b) => b.s - a.s).map((h) => h.i);
}

export const cardsOf = (i: Idea): { front: string; back: string }[] => [
  { front: `${i.name}: what is it, and how do you use it?`, back: `${i.gist}\n\n${i.use}` },
  { front: `Which idea explains this?\n\n${i.ask}`, back: `${i.name}. ${i.gist}` },
];
export const noteOf = (i: Idea): string => `${i.gist}\n\n${i.how}\n\n**For example.** ${i.eg}\n\n**Use it.** ${i.use}\n\n**Where it misleads.** ${i.trap}\n\n[Open it in Learning](${placeOf(i.id)})\n\n## Where I have seen it\n\n- `;
