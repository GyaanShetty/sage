/**
 * "friday 6pm", taken out of a sentence.
 *
 * Small on purpose: the handful of ways a person types a time into a command
 * line, read in his own time zone. Anything it does not recognise stays in the
 * text, because a task called "Book tomorrowland tickets" must keep its name.
 */

export interface When {
  at: Date | null;
  /** True when an hour was given and not only a day. */
  timed: boolean;
  /** The sentence with the time taken out. */
  rest: string;
}

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Minutes the zone is ahead of UTC at that moment. */
export function zoneOffset(at: Date, tz: string): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", {
    timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(at).map((x) => [x.type, x.value]));
  const local = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((local - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

/** What a task with a day and no hour is due at. */
const EVENING = 18;

export function readWhen(text: string, tz: string, now = new Date()): When {
  let rest = ` ${text.trim()} `;
  const take = (re: RegExp): RegExpMatchArray | null => {
    const m = rest.match(re);
    if (m) rest = rest.replace(m[0], " ");
    return m;
  };
  const tidy = () => rest.replace(/\s+/g, " ").trim();

  const span = take(/\s(?:in)\s+(\d{1,3}|an?|half an)\s*(minutes?|mins?|m|hours?|hrs?|h|days?|d|weeks?|w)(?=\s)/i);
  if (span) {
    const n = /half/i.test(span[1]) ? 0.5 : /^an?$/i.test(span[1]) ? 1 : Number(span[1]);
    const u = span[2][0].toLowerCase();
    const ms = n * (u === "m" ? 60_000 : u === "h" ? 3_600_000 : u === "d" ? 86_400_000 : 7 * 86_400_000);
    return { at: new Date(now.getTime() + ms), timed: true, rest: tidy() };
  }

  const shift = zoneOffset(now, tz) * 60_000;
  const here = new Date(now.getTime() + shift); // read with the UTC getters
  let day: number | null = null; // days from today
  let hour: number | null = null, minute = 0;

  const word = take(/\s(?:by\s+|on\s+)?(today|tonight|tomorrow|tmrw|tmr)(?=[\s,.!?])/i)?.[1].toLowerCase();
  if (word) { day = word.startsWith("t") && word !== "today" && word !== "tonight" ? 1 : 0; if (word === "tonight") hour = 21; }

  if (day === null) {
    const m = take(/\s(?:(?:by|on|next|this)\s+)?(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|rsday|sday|urday)?(?=[\s,.!?])/i);
    if (m) {
      const to = DAYS.findIndex((d) => d.startsWith(m[1].toLowerCase().slice(0, 3)));
      day = (to - here.getUTCDay() + 7) % 7 || 7;
    }
  }
  if (day === null) {
    const m = take(new RegExp(`\\s(?:by\\s+|on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+(${MONTHS.join("|")})[a-z]*(?=[\\s,.!?])`, "i"));
    if (m) {
      const month = MONTHS.indexOf(m[2].toLowerCase());
      const today = Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate());
      let at = Date.UTC(here.getUTCFullYear(), month, Number(m[1]));
      if (at < today) at = Date.UTC(here.getUTCFullYear() + 1, month, Number(m[1]));
      day = Math.round((at - today) / 86_400_000);
    }
  }

  const clock = take(/\s(?:at\s+|by\s+|@\s*)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)(?=[\s,.!?])/i)
    ?? take(/\s(?:at\s+|by\s+|@\s*)?([01]?\d|2[0-3]):(\d{2})(?=[\s,.!?])/)
    ?? take(/\s(?:at|@)\s*(\d{1,2})(?=[\s,.!?])/i);
  if (clock) {
    let h = Number(clock[1]);
    const half = clock[3]?.toLowerCase();
    if (half) h = (h % 12) + (half === "pm" ? 12 : 0);
    // "at 6" with nothing else is the six he is awake for.
    else if (!clock[2] && h >= 1 && h <= 7) h += 12;
    if (h <= 23) { hour = h; minute = Number(clock[2] ?? 0); }
  }

  if (day === null && hour === null) return { at: null, timed: false, rest: text.trim() };
  const timed = hour !== null;
  const at = (d: number) => new Date(
    Date.UTC(here.getUTCFullYear(), here.getUTCMonth(), here.getUTCDate() + d, hour ?? EVENING, minute) - shift,
  );
  // An hour that has gone by, with no day given, means the next one.
  const when = day === null && at(0) <= now ? at(1) : at(day ?? 0);
  return { at: when, timed, rest: tidy() };
}
