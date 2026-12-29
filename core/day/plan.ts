import { readWhen } from "@/lib/when";

/**
 * A day in a sentence: "gym at 8, call Sam at 9 and pay the rent friday".
 *
 * Split into the things it names, each with its own time. An hour with no am or
 * pm is a guess, so it says so and can be turned over; the guess is the next
 * one that has not gone by.
 */
export interface Planned {
  title: string;
  at: Date | null;
  timed: boolean;
  /** The hour was given without saying which half of the day. */
  guessed: boolean;
}

const HALF = 12 * 3_600_000;
const BARE = /\s(?:at|@)\s*(1[0-2]|[1-9])(?:[:.]\d{2})?(?=[\s,.!?]|$)(?!\s*(?:am|pm))/i;
const DATED = /\b(today|tonight|tomorrow|tmrw|tmr|(?:sun|mon|tue|wed|thu|fri|sat)[a-z]*|\d{1,2}(?:st|nd|rd|th)?\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/i;

/** "and" joins two things only when the first already has its time: "call mum and dad at 9" is one call. */
function pieces(text: string, tz: string, now: Date): string[] {
  const out: string[] = [];
  for (const part of text.split(/\s*(?:[,;\n]+|\bthen\b)\s*/i)) {
    let held = "";
    for (const bit of part.split(/\s+and\s+/i)) {
      if (held && !readWhen(held, tz, now).at) held += ` and ${bit}`;
      else { if (held) out.push(held); held = bit; }
    }
    if (held) out.push(held);
  }
  return out.map((s) => s.replace(/^(?:and|then|also)\s+/i, "").trim()).filter(Boolean);
}

export function readDay(text: string, tz: string, now = new Date()): Planned[] {
  return pieces(text, tz, now).slice(0, 12).map((bit) => {
    const w = readWhen(bit, tz, now);
    const title = w.rest.replace(/\s+(?:at|by|on)$/i, "").replace(/^[\s.,]+|[\s.,]+$/g, "");
    let at = w.at;
    const guessed = w.timed && BARE.test(` ${bit}`) && !/\b\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)\b/i.test(bit);
    if (guessed && at && !DATED.test(bit)) {
      // Whichever of the two eights comes next.
      const both = [at.getTime() - 2 * HALF, at.getTime() - HALF, at.getTime(), at.getTime() + HALF];
      at = new Date(both.find((t) => t > now.getTime()) ?? at.getTime());
    }
    return { title: title ? title[0].toUpperCase() + title.slice(1) : "", at, timed: w.timed, guessed };
  }).filter((p) => p.title);
}

/** The other half of the same day. */
export function turnOver(at: Date, tz: string): Date {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hourCycle: "h23", timeZone: tz }).format(at));
  return new Date(at.getTime() + (h < 12 ? HALF : -HALF));
}
