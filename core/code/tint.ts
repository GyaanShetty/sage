/** Which words of the code are which, enough to read it by. Never changes a character. */
export type Tint = "word" | "text" | "num" | "note" | "";
const WORDS = new Set("and as assert async await auto bool boolean break case catch char class const continue def default defer del do double elif else enum except export extends False false final finally float fn for from func function global go if impl implements import in int interface is lambda let long loop map match mod mut namespace new nil None nonlocal not null nullptr or package pass private protected pub public raise range return self Self static str string struct super switch template this throw True true try type typeof undefined unsigned use using var vector virtual void where while with yield".split(" "));

export function tint(code: string, lang: string): { t: Tint; s: string }[] {
  const hash = lang === "python3";
  const re = new RegExp([hash ? /("""[\s\S]*?(?:"""|$)|'''[\s\S]*?(?:'''|$)|#[^\n]*)/ : /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))/, /("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\.|[^`\\])*`?)/, /(\b\d[\w.]*\b)/, /([A-Za-z_]\w*)/].map((r) => r.source).join("|"), "g");
  const out: { t: Tint; s: string }[] = [];
  const put = (t: Tint, s: string) => { if (!s) return; const last = out[out.length - 1]; if (last?.t === t) last.s += s; else out.push({ t, s }); };
  let at = 0;
  for (const m of code.matchAll(re)) {
    put("", code.slice(at, m.index));
    put(m[1] !== undefined ? "note" : m[2] !== undefined ? "text" : m[3] !== undefined ? "num" : WORDS.has(m[4]) ? "word" : "", m[0]);
    at = m.index + m[0].length;
  }
  put("", code.slice(at));
  return out;
}
