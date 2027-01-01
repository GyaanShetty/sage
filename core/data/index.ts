import { z } from "zod";
import { TZ } from "@/lib/config";

/** What is told about a table: its columns, and what a value looks like with every letter and digit rubbed out. */
export interface Shape { name: string; rows: number; cols: { name: string; type: string; like: string[]; blank: number; distinct: number }[] }

const col = z.object({ name: z.string().max(120), type: z.string().max(20), like: z.array(z.string().max(60)).max(4), blank: z.number(), distinct: z.number() });
export const shapes = z.array(z.object({ name: z.string().max(120), rows: z.number(), cols: z.array(col).max(60) })).min(1).max(6);

/** Letters become x and digits 9, so a date still reads as a date and a name says nothing. */
export const rub = (s: string): string => s.replace(/\p{L}|\p{M}/gu, "x").replace(/\p{N}/gu, "9").slice(0, 60);
/** An error quotes the value it choked on. */
export const rubError = (s: string): string => s.replace(/(['"`])((?:\\.|(?!\1).)*)\1/g, (_, q: string, v: string) => q + (/^(?:[a-z_][\w.]*|main\.py)$/i.test(v) && v.length < 24 ? v : rub(v)) + q).replace(/\d{4,}/g, (d) => "9".repeat(d.length)).slice(-1500);

/** Questions this table can answer, made from its columns without asking anybody. */
export function questions(all: Shape[]): string[] {
  const t = all[0]; if (!t) return [];
  const date = t.cols.find((c) => c.type === "date"), nums = t.cols.filter((c) => c.type === "number" && !/^(?:id|index|year|pin(?:code)?|(?:(?:s|sr|a\/?c|account|chq|cheque|ref|roll|phone|mobile)\.?\s*)?(?:no|number)\.?|phone|mobile|.*\bid)$/i.test(c.name.trim())), word = t.cols.filter((c) => c.type === "text" && c.distinct > 1 && c.distinct < t.rows * 0.9).sort((a, b) => a.distinct - b.distinct);
  const money = nums.find((c) => /debit|withdraw|spent|amount|paid|cost|price|total|marks|score|minutes|steps/i.test(c.name)) ?? nums[0], out: string[] = [];
  if (date && money) out.push(`${money.name} by month, as a chart`);
  if (word[0] && money) out.push(`Top 10 ${word.at(-1)!.name} by ${money.name}`);
  if (word[0] && !money) out.push(`How many of each ${word[0].name}?`);
  if (money) out.push(`Anything unusual in ${money.name}?`);
  if (nums.length > 1) out.push(`How do ${nums[0].name} and ${nums[1].name} move together?`);
  out.push("What stands out here?");
  return [...new Set(out)].slice(0, 4);
}

/** Rows as a file, for what SAGE already holds. */
export function toCsv(rows: Record<string, unknown>[]): string {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))], cell = (v: unknown) => { const s = v === null || v === undefined ? "" : String(v); return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [cols.map(cell).join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

/** A name that is safe to write down, and not one that is taken. */
export function fileName(want: string, taken: string[]): string {
  const m = /^(.*?)(\.[a-z0-9]{1,5})?$/i.exec(want.replace(/[^\p{L}\p{N}._ -]/gu, "_").replace(/^\.+/, "").trim())!, base = (m[1] || "table").slice(0, 60), ext = (m[2] ?? ".csv").toLowerCase();
  let name = base + ext; for (let i = 2; taken.includes(name); i++) name = `${base} ${i}${ext}`;
  return name;
}

/**
 * Reads every file into `tables`, by name, and the first into `df`.
 *
 * A file from a bank starts with an address and ends with a disclaimer, and
 * writes 1,23,456.00 Cr. So the header is looked for, and a column is a number
 * or a date when nearly all of it is.
 */
export const LOAD = `
import tzdata
import csv as _csv, io as _io, re as _re, json as _json
import pandas as pd, numpy as np
def _rows(path):
    if _re.search(r"\\.xls[xmb]?$", path, _re.I):
        s = pd.read_excel(path, header=None, dtype=object, sheet_name=None, engine="calamine")
        return {k: [["" if v is None or v != v else (str(v)[:-9] if str(v).endswith(" 00:00:00") else str(v)) for v in r] for r in d.itertuples(index=False, name=None)] for k, d in s.items() if len(d)}
    b = open(path, "rb").read()
    for enc in (["utf-16"] if b[:2] in (b"\\xff\\xfe", b"\\xfe\\xff") else ["utf-8-sig", "cp1252", "latin-1"]):
        try: t = b.decode(enc); break
        except UnicodeDecodeError: pass
    if _re.search(r"\\.json$", path, _re.I):
        j = _json.loads(t); j = j if isinstance(j, list) else next((v for v in j.values() if isinstance(v, list)), [j])
        d = pd.json_normalize(j); return {"": [[str(c) for c in d.columns]] + [["" if v is None or (isinstance(v, float) and v != v) else str(v) for v in r] for r in d.itertuples(index=False, name=None)]}
    lines = [l for l in t.splitlines() if l.strip()][:200]
    def even(c):
        n = [l.count(c) for l in lines if l.count(c)]
        return (max(n.count(x) * min(x, 6) for x in set(n)) if n else 0)
    sep = max([",", ";", "\\t", "|"], key=even)
    return {"": [r for r in _csv.reader(_io.StringIO(t), delimiter=sep)]}
_MONEY = _re.compile(r"^[-+(]?\\s*(?:₹|Rs\\.?|INR|\\$|€|£)?\\s*[-+]?[\\d,]*\\.?\\d+\\s*(?:%|Cr\\.?|Dr\\.?)?\\)?$", _re.I)
_DATE = _re.compile(r"^(?:\\d{4}[-/.]\\d{1,2}[-/.]\\d{1,2}|\\d{1,2}[-/. ](?:\\d{1,2}|[A-Za-z]{3,9})[-/., ]+\\d{2,4}|[A-Za-z]{3,9} \\d{1,2},? \\d{4})(?:[T ,]+\\d{1,2}:\\d{2}.*)?$")
def _number(s):
    s = _re.sub(r"^([^.]*),(\\d{1,2})$", r"\\1.\\2", s)  # 78,5 is a decimal: nobody groups by one or two at the end
    neg = s.startswith("(") or _re.search(r"dr\\.?\\)?$", s, _re.I)
    v = float(_re.sub(r"[^\\d.eE-]", "", _re.sub(r"(?i)rs\\.?|inr|cr\\.?|dr\\.?", "", s)) or "nan")
    return -abs(v) if neg else v
def _column(s):
    t = s.astype(str).str.strip().replace({"": None, "-": None, "--": None, "NA": None, "N/A": None, "nan": None, "None": None, "null": None}); k = t.dropna()
    if not len(k): return t
    if k.str.match(_DATE).mean() >= .9:
        first = not k.str.match(r"^\\d{4}").mean() > .5
        a = pd.to_datetime(t, format="mixed", dayfirst=first, errors="coerce", utc=bool(k.str.contains(r"(?:Z|[+-]\\d{2}:?\\d{2})$").mean() > .5))
        if first and a.isna().sum() - t.isna().sum() > len(k) * .1: a = pd.to_datetime(t, format="mixed", dayfirst=False, errors="coerce")
        if getattr(a.dt, "tz", None) is not None: a = a.dt.tz_convert(_ZONE).dt.tz_localize(None)
        return a
    if k.str.match(_MONEY).mean() >= .9 and not k.str.match(r"^0\\d").mean() > .5 and not k.str.match(r"^\\+?\\d{10,}$").mean() > .5:
        n = t.map(lambda v: _number(v) if isinstance(v, str) and _MONEY.match(v) else np.nan).astype(float)
        return n.astype("Int64") if (n.dropna() % 1 == 0).all() and k.str.contains(r"[.,]\\d{1,2}$").mean() < .5 else n
    return t
def _table(rows):
    full = [sum(1 for c in r if str(c).strip()) for r in rows]; some = [n for n in full if n]
    if not some: return None
    wide = max(set(some), key=lambda n: (some.count(n) * min(n, 8), n)); most = max(some)
    need = max(1, int(round(max(wide, most * .6) * .7)))
    top = next((i for i, n in enumerate(full) if n >= need and sum(bool(_MONEY.match(str(c).strip())) for c in rows[i] if str(c).strip()) <= n * .3), None)
    named = top is not None; top = top if named else next(i for i, n in enumerate(full) if n >= need)
    w = max(len(r) for r in rows[top:]); head = [str(c).strip() for c in rows[top]] if named else []
    seen, cols = {}, []
    for i in range(w):
        c = _re.sub(r"\\s+", " ", head[i]) if i < len(head) and head[i] else f"Column {i + 1}"; seen[c] = seen.get(c, 0) + 1; cols.append(c if seen[c] == 1 else f"{c} {seen[c]}")
    low = max(1, int(wide * .5)); body = [list(r) + [""] * (w - len(r)) for r, n in zip(rows[top + named:], full[top + named:]) if n >= low and [str(c).strip() for c in r] != head]
    d = pd.DataFrame(body, columns=cols); d = d.loc[:, [c for c in d.columns if d[c].astype(str).str.strip().ne("").any() or not c.startswith("Column ")]]
    return d.apply(_column) if len(d) else d
tables = {}
for _n in _FILES:
    for _s, _r in _rows(_n).items():
        _d = _table(_r)
        if _d is not None and len(_d): tables[_n if _n not in tables else f"{_n} / {_s}"] = _d
if not tables: raise SystemExit("There was no table in that.")
df = next(iter(tables.values()))
`;
/** What is in them, for the page and for the one that writes the program. */
export const LOOK = `
def _rub(v): return _re.sub(r"\\d", "9", _re.sub(r"[^\\W\\d_]", "x", str(v)))[:60]
def _kind(s): return "date" if str(s.dtype).startswith("datetime") else "number" if pd.api.types.is_numeric_dtype(s) else "text"
print(_json.dumps([{"name": n, "rows": len(d), "cols": [{"name": str(c)[:120], "type": _kind(d[c]), "like": [] if _kind(d[c]) == "date" else list(dict.fromkeys(_rub(v) for v in d[c].dropna().head(60)))[:3], "blank": int(d[c].isna().sum()), "distinct": int(d[c].nunique())} for c in d.columns[:60]]} for n, d in list(tables.items())[:6]]))
show(df.head(50))
`;
export const loader = (files: string[]): string => `_FILES = ${JSON.stringify(files)}\n_ZONE = ${JSON.stringify(TZ)}\n${LOAD}`;
