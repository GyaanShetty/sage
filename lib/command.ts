/**
 * What a typed or spoken line is asking for.
 *
 * One reader for the Core's command line and for voice. Voice used to look for
 * the whole sentence inside a page's name, so "open markets" never opened
 * markets.
 */

import { onlyFood, readFood } from "@/core/fitness/food";
import { readSound, type SoundAsk } from "@/core/sound";
import { readPlace } from "@/core/life";
import { readAsk } from "@/core/picture";
import { readWhen } from "./when";

export interface PageRef { href: string; label: string; hint?: string; group?: string }

/** Something SAGE works out and shows, rather than does. */
export type Reading = "about" | "if" | "split" | "teach" | "next" | "off" | "week" | "night" | "worth" | "dates" | "products";

export type Measure = "waterMl" | "sleepHours" | "weightKg" | "steps";

export type Command =
  | { kind: "page"; href: string }
  | { kind: "task"; title: string; at: string | null }
  | { kind: "remind"; text: string; at: string }
  | { kind: "note"; text: string }
  | { kind: "journal"; text: string }
  | { kind: "read"; what: Reading; text: string }
  | { kind: "spend"; amount: number; merchant: string; category?: string }
  | { kind: "came"; amount: number; from: string; source: string }
  | { kind: "holds"; amount: number; name: string }
  | { kind: "habit"; name: string }
  /** A figure for today's body. Water adds up, the rest replace. */
  | { kind: "measure"; what: Measure; value: number }
  /** Food, in the words it was said in. */
  | { kind: "ate"; text: string }
  | { kind: "focus"; minutes: number; on: string }
  /** Someone was spoken to today. */
  | { kind: "touch"; name: string }
  /** A product and what happened to it. The name is matched by whoever has the list. */
  | { kind: "move"; reason: "sale" | "restock" | "return" | "count"; qty: number; price: number | null; text: string }
  | { kind: "work"; what: "issue" | "idea"; text: string }
  | { kind: "watch"; symbol: string }
  /** Something to listen to, or the end of it. */
  | { kind: "sound"; ask: SoundAsk }
  | { kind: "sum"; expression: string; value: number }
  | { kind: "become"; what: string }
  | { kind: "ask"; text: string };

const GO = /^(?:please\s+|hey\s+sage[,\s]+|sage[,\s]+)?(?:can you\s+|could you\s+)?(?:open(?: up)?|go(?: over)? to|goto|take me(?: over)? to|show(?: me)?|navigate to|switch(?: over)? to|jump to|bring up|pull up|launch)\s+/i;
const FILLER = /\b(?:the|my|a|an|page|screen|tab|view|please|for me|now|section|up)\b/gi;

const plain = (s: string) => s.toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9+&/ ]/g, " ").replace(/\s+/g, " ").trim();
const singular = (w: string) => (w.length > 3 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

/** How well a page answers a query. Nought is not at all. */
export function pageScore(page: PageRef, query: string, aliases: Record<string, string>): number {
  const q = plain(query);
  if (!q) return 0;
  const label = plain(page.label), slug = plain(page.href.slice(1).replace(/-/g, " "));
  if (label === q || slug === q || singular(label) === singular(q)) return 100;
  if (label.startsWith(q) || slug.startsWith(q)) return 80;
  if (label.split(" ").some((w) => w.startsWith(q))) return 70;
  if (aliases[q] === page.href || aliases[singular(q)] === page.href) return 65;
  if (q.length > 2 && (label.includes(q) || slug.includes(q))) return 60;
  if (q.length > 2 && plain(page.hint ?? "").split(" ").some((w) => w.startsWith(q))) return 40;
  if (q.length > 1 && Object.entries(aliases).some(([w, href]) => href === page.href && w.startsWith(q))) return 30;
  return 0;
}

/** The page a phrase names, or null when it names none clearly. */
export function findPage<T extends PageRef>(phrase: string, pages: T[], aliases: Record<string, string>): T | null {
  const whole = plain(phrase.replace(GO, "").replace(FILLER, " "));
  if (!whole) return null;
  const best = (q: string, floor: number): T | null => {
    let top: T | null = null, at = floor - 1;
    for (const p of pages) { const s = pageScore(p, q, aliases); if (s > at) { at = s; top = p; } }
    return top;
  };
  const straight = best(whole, 30);
  if (straight) return straight;
  // A sentence around the name: the longest run of words that is one.
  const words = whole.split(" ");
  for (let n = Math.min(3, words.length); n > 0; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const run = words.slice(i, i + n).join(" ");
      if (run.length < 3) continue;
      const hit = best(run, 65);
      if (hit) return hit;
    }
  }
  return null;
}

/** Whether a sentence is an instruction to go somewhere. */
export const wantsToGo = (text: string): boolean => GO.test(text.trim());

/**
 * Sums, without `eval`. Numbers, + - * / %, brackets, and nothing else.
 * Null for anything that is not a complete expression.
 */
export function calculate(source: string): number | null {
  const s = source.replace(/[,\s₹]/g, "").replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
  if (!/^[\d.+\-*/%()]+$/.test(s)) return null;
  let i = 0;
  const factor = (): number => {
    if (s[i] === "-") { i++; return -factor(); }
    if (s[i] === "(") {
      i++;
      const v = sum();
      if (s[i++] !== ")") return NaN;
      return percent(v);
    }
    const m = s.slice(i).match(/^\d+\.?\d*|^\.\d+/);
    if (!m) return NaN;
    i += m[0].length;
    return percent(Number(m[0]));
  };
  const percent = (v: number) => (s[i] === "%" && !/[\d.(]/.test(s[i + 1] ?? "") ? (i++, v / 100) : v);
  const product = (): number => {
    let v = factor();
    while (s[i] === "*" || s[i] === "/" || s[i] === "%") {
      const op = s[i++], r = factor();
      v = op === "*" ? v * r : op === "/" ? v / r : v % r;
    }
    return v;
  };
  const sum = (): number => {
    let v = product();
    while (s[i] === "+" || s[i] === "-") v = s[i++] === "+" ? v + product() : v - product();
    return v;
  };
  const v = sum();
  return i === s.length && Number.isFinite(v) ? v : null;
}

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The ones with something to say after them, and the ones that stand alone. */
const READ_WITH: [Reading, RegExp][] = [
  ["about", /^(?:about|dossier(?: on)?|file on|brief me on|what do (?:i|you|we) know about)[:\s]+(.+?)\??$/i],
  ["if", /^(?:what if|what happens if|play out|should i)[:\s]+(.+?)\??$/i],
  ["teach", /^(?:(?:teach me(?: about)?|lesson on|define|meaning of)[:\s]+(.+?)|what does (.+?) mean)\??$/i],
  ["split", /^(?:break down|break up|split(?: up)?)[:\s]+(.+)$/i],
];
const READ_ALONE: [Reading, RegExp][] = [
  ["teach", /^(?:teach me(?: something)?|next lesson|what should i learn(?: next| now| today)?)\??$/i],
  ["next", /^(?:what(?:['’]?s| is)? (?:next|now)|what should i do(?: (?:now|next|first))?)\??$/i],
  ["off", /^(?:what(?:['’]?s| is) (?:off|odd|unusual|different)|anything (?:off|odd|unusual))\??$/i],
  ["week", /^(?:my week|week(?:ly)? report|how(?:['’]?s| was| is) my week|how did my week go)\??$/i],
  ["night", /^(?:last night|overnight|night shift|what did you do (?:last night|overnight))\??$/i],
  ["worth", /^(?:(?:my )?net worth|what am i worth|how much am i worth|what do i own)\??$/i],
  ["dates", /^(?:what(?:['’]?s| is) (?:due|expiring|renewing|coming up)|what (?:expires|renews)(?: next| soon)?|(?:my )?renewals)\??$/i],
  ["products", /^(?:how are my products(?: doing)?|my products|products? report|is everything up|what(?:['’]?s| is) down)\??$/i],
];

/** "500 ml water", "slept 7h 30", "weigh 71.2 kg", "8,000 steps". */
export function readMeasure(text: string): { what: Measure; value: number } | null {
  const t = text.trim().toLowerCase().replace(/(\d),(?=\d{2,3}\b)/g, "$1");
  const ok = (what: Measure, value: number, from: number, to: number) => (value >= from && value <= to ? { what, value } : null);
  const wet = /\b(water|drank)\b/.test(t);
  let m = t.match(/^(?:i\s+)?(?:(?:drank|had|water)[:\s]+)?(\d+(?:\.\d+)?|an?|half an?)\s*(ml|l|lit(?:re|er)s?|glass(?:es)?|cups?)(?:\s+(?:of\s+)?water)?$/);
  if (m && (wet || /^(ml|l|lit)/.test(m[2]))) {
    const n = /^half/.test(m[1]) ? 0.5 : /^an?$/.test(m[1]) ? 1 : Number(m[1]);
    return ok("waterMl", Math.round(n * (m[2] === "ml" ? 1 : m[2][0] === "l" ? 1000 : 250)), 10, 6000);
  }
  m = t.match(/^(?:i\s+)?(?:slept|sleep)[:\s]+(?:for\s+)?(\d+(?:\.\d+)?)(?:\s*(?:h(?:ours?|rs?)?|:)\s*(?:and\s+)?(\d{1,2})?\s*(?:m(?:in(?:ute)?s?)?)?)?$/) ?? t.match(/^(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?(?:\s*(\d{1,2})\s*m(?:in(?:ute)?s?)?)?\s+(?:of\s+)?sleep$/);
  if (m) return ok("sleepHours", Math.round((Number(m[1]) + Number(m[2] ?? 0) / 60) * 100) / 100, 0.5, 20);
  m = t.match(/^(?:i\s+)?weigh(?:ed|t)?[:\s]+(?:is\s+)?(\d+(?:\.\d+)?)\s*(kgs?|kilos?|lbs?|pounds?)?$/);
  if (m) return ok("weightKg", Math.round(Number(m[1]) * (/^(lb|po)/.test(m[2] ?? "") ? 0.45359 : 1) * 10) / 10, 25, 350);
  m = t.match(/^(?:i\s+)?(?:(?:walked|did)\s+)?(\d+(?:\.\d+)?)\s*(k)?\s*steps$/) ?? t.match(/^steps[:\s]+(\d+(?:\.\d+)?)\s*(k)?$/);
  if (m) return ok("steps", Math.round(Number(m[1]) * (m[2] ? 1000 : 1)), 1, 150_000);
  return null;
}

/**
 * Read a line that starts with a verb. Null when it is only a search, which is
 * most of what gets typed.
 */
const figure = (n: string, by?: string): number => Number(n.replace(/,/g, "")) * (/^\s*k$/i.test(by ?? "") ? 1000 : /^\s*l/i.test(by ?? "") ? 100_000 : 1);
const PAID_BY = "salary|stipend|freelance|gift|refund|interest|pocket money|allowance";
/** Money that came in. "Got 3 eggs" is not, so it wants a rupee sign, a round word for it, or a sum worth writing down. */
function readCame(text: string): Extract<Command, { kind: "came" }> | null {
  const amt = "(₹|rs\\.?|inr)?\\s*([\\d,]+(?:\\.\\d+)?)(k|l| lakhs?)?\\b\\s*(rs|rupees|bucks)?";
  const a = text.match(new RegExp(`^(?:i\\s+)?(?:got|received|earned|made|was paid|got paid)\\s+${amt}\\s*(?:(?:from|for|as|in|of)\\s+(?:an?\\s+|the\\s+|my\\s+)?(.{2,60})|(${PAID_BY}))?$`, "i"));
  const b = a ? null : text.match(new RegExp(`^(?:my\\s+)?(${PAID_BY})(?:\\s+(?:came|came in|of|is in|credited|received))?[:\\s]+${amt}$`, "i"));
  const n = a ? figure(a[2], a[3]) : b ? figure(b[3], b[4]) : 0, from = (a ? a[5] ?? a[6] : b?.[1])?.trim() ?? "";
  if (!(n > 0)) return null;
  const source = from.match(new RegExp(PAID_BY.replace("|pocket money|allowance", ""), "i"))?.[0].toLowerCase() ?? (/pocket money|allowance/i.test(from) ? "gift" : "other");
  if (a && !a[1] && !a[4] && source === "other" && n < 100) return null;
  return { kind: "came", amount: n, from: capital(from), source };
}

export function readCommand(line: string, tz: string, now = new Date()): Command | null {
  const text = line.trim();
  if (!text) return null;

  const sum = text.replace(/^=/, "");
  if (/^=/.test(text) || (/\d\s*[+\-*/×÷%]\s*[\d(]/.test(sum) && !/[a-z]/i.test(sum))) {
    const value = calculate(sum);
    if (value !== null) return { kind: "sum", expression: sum.trim(), value };
  }

  let m = text.match(/^(?:add\s+(?:a\s+)?)?(?:task|todo|to-do)[:\s]+(.+)$/i);
  if (m) {
    const w = readWhen(m[1], tz, now);
    return w.rest ? { kind: "task", title: capital(w.rest), at: w.at?.toISOString() ?? null } : null;
  }

  m = text.match(/^(?:remind(?:er)?(?:\s+me)?)[:\s]+(?:to\s+)?(.+)$/i);
  if (m) {
    const w = readWhen(m[1], tz, now);
    // A reminder with no time is a task. Guessing an hour would be worse.
    const rest = w.rest.replace(/^(?:to|about)\s+/i, "");
    if (!rest) return null;
    return w.at ? { kind: "remind", text: capital(rest), at: w.at.toISOString() } : { kind: "task", title: capital(rest), at: null };
  }

  m = text.match(/^(?:note|jot)[:\s]+(.+)$/i);
  if (m) return { kind: "note", text: capital(m[1].trim()) };

  m = text.match(/^(?:journal|diary|dear diary)[:,\s]+(.+)$/i);
  if (m) return { kind: "journal", text: capital(m[1].trim()) };

  const heard = readSound(text);
  if (heard) return { kind: "sound", ask: heard };

  const what = readAsk(text);
  if (what) return { kind: "become", what };

  // "What should I do next" is a reading; "should I take the job" is another.
  for (const [what, says] of READ_ALONE) if (says.test(text)) return { kind: "read", what, text: "" };
  for (const [what, says] of READ_WITH) { const r = text.match(says); if (r) return { kind: "read", what, text: (r[1] ?? r[2]).trim() }; }

  // "Money this week" is a place on the home screen.
  const place = readPlace(text);
  if (place) return { kind: "page", href: place };

  m = text.match(/^(?:spent|spend|paid|expense)[:\s]+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)\s*(?:rs|rupees|bucks)?\s*(?:on|for|at|to)?\s*(.*)$/i);
  if (m) {
    const amount = Number(m[1].replace(/,/g, ""));
    const tag = m[2].match(/#([\w-]+)/);
    const merchant = m[2].replace(/#[\w-]+/, "").trim();
    if (amount > 0) return { kind: "spend", amount, merchant: capital(merchant || "Cash"), ...(tag ? { category: tag[1].toLowerCase() } : {}) };
  }

  const came = readCame(text);
  if (came) return came;
  // "balance 42,000", "HDFC balance is 42,000", "I have 1,800 in cash".
  m = text.match(/^(?:my\s+)?(?:(.{2,30}?)\s+)?balance\s+(?:is\s+|now\s+|=\s*)*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)(k|l| lakhs?)?(?:\s+in\s+(?:my\s+|the\s+)?(.{2,40}))?$/i);
  if (m) { const amount = figure(m[2], m[3]), name = (m[1] ?? m[4] ?? "").replace(/\b(?:bank|account)\b/gi, "").trim(); if (amount >= 0) return { kind: "holds", amount, name: capital(name) }; }
  m = text.match(/^i(?:'ve got| have)\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)(k|l| lakhs?)?\s*(?:rs|rupees)?\s+(?:left\s+)?in\s+(?:my\s+|the\s+)?((?:[\w ]{2,24}\s)?(?:bank|account|wallet)|cash)$/i);
  if (m) { const amount = figure(m[1], m[2]), name = m[3].replace(/\b(?:bank|account)\b/gi, "").trim(); if (amount >= 0) return { kind: "holds", amount, name: capital(name) }; }

  // Only what has a food in it that is known. "Ate out with Sam" is for somebody cleverer than this.
  m = text.match(/^(?:i\s+)?(?:just\s+)?(ate|had|eaten)\s+(.+)$/i);
  if (m) { if (m[1].toLowerCase() === "had" ? onlyFood(m[2]) : readFood(m[2]).got.length) return { kind: "ate", text: m[2].trim() }; }

  const measured = readMeasure(text);
  if (measured) return { kind: "measure", ...measured };

  m = text.match(/^(?:focus|pomodoro)\s+(?:for\s+)?(\d{1,3})\s*(?:m|mins?|minutes?)?(?:\s+(?:on\s+)?(.+))?$/i);
  if (m && Number(m[1]) >= 1 && Number(m[1]) <= 240) return { kind: "focus", minutes: Number(m[1]), on: (m[2] ?? "").trim() };
  m = text.match(/^focus\s+on\s+(.+)$/i);
  if (m) return { kind: "focus", minutes: 25, on: m[1].trim() };

  m = text.match(/^(sold|restock(?:ed)?|returned|counted)[:\s]+(?:(\d{1,6})\s*(?:x\s+)?)?(.+?)(?:\s+(at|for)\s+(?:₹|rs\.?\s*)?([\d,]+(?:\.\d+)?))?$/i);
  if (m) {
    const qty = Number(m[2] ?? 1), said = m[5] ? Number(m[5].replace(/,/g, "")) : null, word = m[1].toLowerCase();
    // "At" is each, "for" is the lot.
    const price = said === null ? null : m[4].toLowerCase() === "for" && qty ? said / qty : said;
    return { kind: "move", reason: word === "sold" ? "sale" : word === "returned" ? "return" : word === "counted" ? "count" : "restock", qty, price, text: m[3].trim() };
  }
  m = text.match(/^(bug|issue|idea)\s+(?:in|with|for|on)\s+(.+)$/i);
  if (m) return { kind: "work", what: m[1].toLowerCase() === "idea" ? "idea" : "issue", text: m[2].trim() };
  m = text.match(/^(?:watch|follow)\s+([a-z][a-z0-9&-]{1,19})$/i);
  if (m) return { kind: "watch", symbol: m[1].toUpperCase() };
  m = text.match(/^compare\s+([a-z][a-z0-9&-]{1,19})\s+(?:and|with|to|vs\.?)\s+([a-z][a-z0-9&-]{1,19})$/i);
  if (m) return { kind: "page", href: `/crowler?s=${encodeURIComponent(m[1].toUpperCase())}&vs=${encodeURIComponent(m[2].toUpperCase())}` };
  m = text.match(/^(?:i\s+)?own\s+(?:an?\s+|the\s+|my\s+)?(.+)$/i);
  if (m) return { kind: "page", href: `/assets?add=1&name=${encodeURIComponent(capital(m[1].trim()))}` };

  m = text.match(/^(?:(?:i\s+)?(?:spoke|talked)\s+(?:to|with)|(?:i\s+)?(?:called|rang|met))[:\s]+(.+?)(?:\s+today)?$/i);
  if (m) return { kind: "touch", name: m[1].trim() };

  m = text.match(/^(?:did|done|tick)[:\s]+(.+)$/i);
  if (m) return { kind: "habit", name: m[1].trim() };

  m = text.match(/^(?:ask|sage)[:,\s]+(.+)$/i);
  if (m) return { kind: "ask", text: m[1].trim() };

  if (/\?$/.test(text) && text.includes(" ")) return { kind: "ask", text };
  return null;
}
