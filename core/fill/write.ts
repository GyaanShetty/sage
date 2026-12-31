/** What can be done to a piece of writing. The words sent to the model for each. */
export const WAYS_TO_WRITE = {
  fix: { name: "Fix spelling and grammar", ask: "Correct the spelling, grammar and punctuation. Change nothing else: keep every word choice, the tone and the line breaks." },
  short: { name: "Make it shorter", ask: "Say the same in about half the words. Keep every fact, name, number and date." },
  clear: { name: "Make it clearer", ask: "Rewrite it so it reads easily: plain words, one idea to a sentence, the point first. Keep every fact and the writer's own voice." },
  warm: { name: "Make it friendlier", ask: "Rewrite it warmer and more personal, without gushing. Keep every fact." },
  formal: { name: "Make it more formal", ask: "Rewrite it for someone senior who the writer doesn't know well. Polite and direct, no stiffness. Keep every fact." },
  list: { name: "Turn it into a list", ask: "Turn it into a short list, one line each, starting each with a hyphen. Keep every fact." },
  more: { name: "Carry on from here", ask: "Carry on writing from where it stops, in the same voice, for two or three sentences. Give only the new part. Invent no facts, names or numbers." },
} as const;
export type WriteHow = keyof typeof WAYS_TO_WRITE;
export const isHow = (v: unknown): v is WriteHow => typeof v === "string" && Object.hasOwn(WAYS_TO_WRITE, v);

/** A model likes to wrap its answer. Take the wrapping off, and leave quotes the writer had. */
export function unwrap(out: string, was: string): string {
  let t = out.trim().replace(/^```[a-z]*\n([\s\S]*?)\n?```$/i, "$1").trim();
  t = t.replace(/^(?:sure|certainly|of course|okay|here(?:'s| is| are))\b[^\n]{0,80}:\s*\n+/i, "");
  if (/^["“][\s\S]*["”]$/.test(t) && !/^["“]/.test(was.trim())) t = t.slice(1, -1).trim();
  return t;
}
