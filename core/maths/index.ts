/** Maths in the middle of ordinary words: where it is, and how it is said aloud. */
export type Piece = { at: number; to: number; text: string; tex?: string; block?: boolean };

/**
 * `$$...$$`, `\[...\]`, `\(...\)` and `$...$`.
 *
 * A dollar is also money. One that opens maths has no space after it, and one
 * that closes it has none before it and no digit after: "$5 and $10" stays as
 * it was written.
 */
const MATHS = /\$\$(?!\s*\$)((?:\\[\s\S]|[^$\\])+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|(?<![\\$\w])\$(?![\s$])((?:\\.|[^$\n\\])+?)(?<!\s)\$(?![\d$])/g;
/** "$5 to my brother and CA$": a price with words after it, and nothing that only maths has. */
const price = (t: string) => /^[\d.,]+[kmb]?\s+[a-z]{2,}/i.test(t) && !/[\\^_=+*{}<>]/.test(t);

export function pieces(text: string): Piece[] {
  const out: Piece[] = []; let at = 0;
  const words = (to: number) => { if (to > at) out.push({ at, to, text: text.slice(at, to) }); };
  if (text.includes("$") || text.includes("\\(") || text.includes("\\[")) for (const m of text.matchAll(MATHS)) {
    const tex = (m[1] ?? m[2] ?? m[3] ?? m[4]).trim();
    if (!tex || (m[4] !== undefined && price(tex))) continue;
    words(m.index); at = m.index + m[0].length;
    out.push({ at: m.index, to: at, text: m[0], tex, ...(m[1] !== undefined || m[2] !== undefined ? { block: true } : {}) });
  }
  words(text.length);
  return out;
}

/** Stands before maths inside a code span, so the page can tell it from code. */
export const MARK = "\u2061";
const CODE = /(^|\n)[ \t]*(`{3,}|~{3,})[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)|(`+)(?!`)[\s\S]*?[^`]\3(?!`)/g;

/**
 * Markdown would read `a_1` and `x*y*z` as italics and drop the slash from
 * `\(`. So maths goes through it as code, and is drawn on the other side.
 */
export function shield(md: string): string {
  const swap = (s: string) => pieces(s).map((p) => (p.tex === undefined || p.tex.includes("`") ? p.text : p.block && /(^|\n)[ \t]*$/.test(s.slice(0, p.at)) && /^[ \t]*(\n|$)/.test(s.slice(p.to)) ? `\n\`\`\`math\n${p.tex.replace(/\n{2,}/g, "\n")}\n\`\`\`\n` : `\`${MARK}${p.tex.replace(/\s*\n\s*/g, " ")}\``)).join("");
  let out = "", at = 0;
  for (const m of md.matchAll(CODE)) { out += swap(md.slice(at, m.index)) + m[0]; at = m.index + m[0].length; }
  return out + swap(md.slice(at));
}

const SAID: [RegExp, string][] = [
  [/\\(?:text|mathrm|mathbf|operatorname|mathit|vec|hat|bar)\s*\{([^{}]*)\}/g, " $1 "], [/\\(?:left|right|,|;|!|quad|qquad|displaystyle)(?![a-z])/g, " "],
  [/\\d?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, " $1 over $2 "], [/\\sqrt\s*\{([^{}]*)\}/g, " the square root of $1 "],
  [/\^\s*(?:\{\s*2\s*\}|2(?!\d))/g, " squared "], [/\^\s*(?:\{\s*3\s*\}|3(?!\d))/g, " cubed "], [/\^\s*\{([^{}]*)\}/g, " to the power $1 "], [/\^\s*(\\?\w+)/g, " to the power $1 "],
  [/_\s*\{([^{}]*)\}/g, " $1 "], [/_\s*(\w)/g, " $1 "], [/\\(?:leq|le)(?![a-z])/g, " at most "], [/\\(?:geq|ge)(?![a-z])/g, " at least "], [/\\(?:neq|ne)(?![a-z])/g, " is not "], [/\\approx/g, " is about "],
  [/\\(?:times|cdot)/g, " times "], [/\\pm/g, " plus or minus "], [/\\infty/g, " infinity "], [/\\sum/g, " the sum of "], [/\\int(?![a-z])/g, " the integral of "], [/\\partial/g, " partial "], [/\\(?:to|rightarrow)(?![a-z])/g, " goes to "],
  [/=/g, " equals "], [/\+/g, " plus "], [/(?<=[\w)}\s])-(?=[\s\w\\({])/g, " minus "], [/</g, " is less than "], [/>/g, " is more than "], [/\\([a-zA-Z]+)/g, " $1 "], [/[{}\\&]/g, " "],
];
/** As somebody would read it out. Fractions inside fractions are done from the inside. */
export function aloud(tex: string): string {
  let s = tex;
  for (let i = 0; i < 4; i++) { const was = s; for (const [a, b] of SAID.slice(0, 11)) s = s.replace(a, b); if (s === was) break; }
  for (const [a, b] of SAID.slice(11)) s = s.replace(a, b);
  return s.replace(/\s+/g, " ").trim();
}
export const mathsAloud = (text: string) => pieces(text).map((p) => (p.tex === undefined ? p.text : aloud(p.tex))).join("");
