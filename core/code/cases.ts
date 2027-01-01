import type { Part } from "./statement";

/**
 * Running an answer against the problem's own examples.
 *
 * The examples are written for people: `nums = [2,7], target = 9`. They are
 * read here, and the answer is sent off with a few lines under it that call it
 * with each and print what came back. Python and JavaScript only: the others
 * would need the types worked out first.
 */
export interface Case { args: { name: string; json: string }[]; want: string | null; mine?: boolean }
export const CAN_CHECK = ["python3", "javascript", "typescript"];

/** Cuts at the commas that are not inside anything. */
export function splitTop(s: string): string[] {
  const out: string[] = []; let deep = 0, q = "", cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) { cur += c; if (c === "\\") cur += s[++i] ?? ""; else if (c === q) q = ""; continue; }
    if (c === '"' || c === "'") q = c;
    else if ("[{(".includes(c)) deep++;
    else if ("]})".includes(c)) deep--;
    if (c === "," && !deep) { out.push(cur); cur = ""; } else cur += c;
  }
  return [...out, cur].map((x) => x.trim()).filter(Boolean);
}
/** A value as the statement writes it, as JSON, or null when it isn't one. */
export function asJson(raw: string): string | null {
  const s = raw.trim().replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false").replace(/\bNone\b/g, "null");
  for (const t of [s, s.replace(/'((?:\\.|[^'\\])*)'/g, (_, x: string) => JSON.stringify(x))]) { try { return JSON.stringify(JSON.parse(t)); } catch { /* not that way */ } }
  return null;
}
export function readInput(line: string): Case["args"] | null {
  const args: Case["args"] = [];
  for (const part of splitTop(line.replace(/\n/g, " "))) {
    const m = /^([A-Za-z_]\w*)\s*=\s*([\s\S]+)$/.exec(part), json = asJson(m ? m[2] : part);
    if (json === null) return null;
    args.push({ name: m?.[1] ?? `a${args.length + 1}`, json });
  }
  return args.length ? args : null;
}
export function readCases(parts: Part[]): Case[] {
  return parts.flatMap((p) => {
    if (p.kind !== "example") return [];
    const row = (k: string) => p.rows.find((r) => r.k.toLowerCase() === k)?.v ?? "", args = readInput(row("input"));
    if (!args) return [];
    return [{ args, want: asJson(row("output").split("\n")[0].replace(/,\s*[A-Za-z_]\w*\s*=.*$/, "")) }];
  });
}

const MARK = "@@sage";
const PY = `
import json as _j, inspect as _i, time as _t, io as _o, contextlib as _c, typing as _ty
def _sage(cases):
    G = globals()
    LN, TN = G.get("ListNode"), G.get("TreeNode")
    def to_list(v):
        d = LN(0); c = d
        for x in v or []:
            c.next = LN(x); c = c.next
        return d.next
    def to_tree(v):
        if not v: return None
        r = TN(v[0]); q = [r]; i = 1
        while q and i < len(v):
            n = q.pop(0)
            if v[i] is not None: n.left = TN(v[i]); q.append(n.left)
            i += 1
            if i < len(v) and v[i] is not None: n.right = TN(v[i]); q.append(n.right)
            i += 1
        return r
    def give(v, h):
        s = str(h)
        if "ListNode" in s: return [to_list(x) for x in v] if s.lower().startswith(("typing.list[", "list[")) else to_list(v)
        if "TreeNode" in s: return to_tree(v)
        return v
    def back(v, h, n=0):
        if LN and isinstance(v, LN):
            o = []
            while v and len(o) < 10000: o.append(v.val); v = v.next
            return o
        if TN and isinstance(v, TN):
            o, q = [], [v]
            while q:
                x = q.pop(0)
                o.append(x.val if x else None)
                if x: q += [x.left, x.right]
            while o and o[-1] is None: o.pop()
            return o
        if v is None: return [] if ("ListNode" in str(h) or "TreeNode" in str(h)) else None
        if isinstance(v, (list, tuple)): return [back(x, "") for x in v]
        if isinstance(v, (set, frozenset)): return [back(x, "") for x in v]
        if isinstance(v, float): return round(v, 5)
        return v
    names = [n for n, f in vars(Solution).items() if callable(f) and not n.startswith("_")]
    for i, (name, args) in enumerate(cases):
        out = _o.StringIO()
        r = {"i": i}
        try:
            # Helpers come and go: the one wanted takes as many things as there are.
            fit = [n for n in names if len(_i.signature(getattr(Solution(), n)).parameters) == len(args)]
            f = getattr(Solution(), (fit or names)[0])
            ps = list(_i.signature(f).parameters.values())
            xs = [give(a, ps[k].annotation if k < len(ps) else "") for k, a in enumerate(args)]
            with _c.redirect_stdout(out):
                t = _t.perf_counter(); v = f(*xs); r["ms"] = round((_t.perf_counter() - t) * 1000, 2)
            h = _i.signature(f).return_annotation
            r["got"] = back(xs[0], "") if v is None and (h is None or h == "None") and xs else back(v, h)
        except Exception as e:
            r["err"] = type(e).__name__ + ": " + str(e)
        r["said"] = out.getvalue()[:600]
        print("${MARK}" + _j.dumps(r, default=str))
`;
const PY_HEAD = `from __future__ import annotations
from typing import *
import math, collections, heapq, bisect, itertools, functools, string, re, random, operator
from collections import *
from functools import *
from itertools import *
from heapq import *
from bisect import *
from math import inf, gcd, sqrt, ceil, floor, log2
class ListNode:
    def __init__(self, val=0, next=None): self.val = val; self.next = next
class TreeNode:
    def __init__(self, val=0, left=None, right=None): self.val = val; self.left = left; self.right = right
`;
const JS = (list: string, name: string, kinds: string, gives: string) => `
;(() => {
  const mk = (t) => t === "ListNode" ? (v) => { let d = { next: null }, c = d; for (const x of v || []) { c.next = new ListNode(x); c = c.next; } return d.next; }
    : t === "ListNode[]" ? (v) => v.map(mk("ListNode")) : t === "TreeNode" ? (v) => { if (!v || !v.length) return null; const r = new TreeNode(v[0]), q = [r]; let i = 1; while (q.length && i < v.length) { const n = q.shift(); if (v[i] != null) { n.left = new TreeNode(v[i]); q.push(n.left); } i++; if (i < v.length && v[i] != null) { n.right = new TreeNode(v[i]); q.push(n.right); } i++; } return r; } : (v) => v;
  const back = (v, t) => { if (v instanceof ListNode) { const o = []; while (v && o.length < 10000) { o.push(v.val); v = v.next; } return o; } if (v instanceof TreeNode) { const o = [], q = [v]; while (q.length) { const x = q.shift(); o.push(x ? x.val : null); if (x) q.push(x.left, x.right); } while (o.length && o[o.length - 1] === null) o.pop(); return o; } if (v == null) return /Node/.test(t) ? [] : null; if (v instanceof Set) return [...v]; if (Array.isArray(v)) return v.map((x) => back(x, "")); if (typeof v === "number" && !Number.isInteger(v)) return Math.round(v * 1e5) / 1e5; return v; };
  const kinds = ${kinds}, log = console.log;
  ${list}.forEach((args, i) => {
    const r = { i }, said = []; console.log = (...a) => said.push(a.map((x) => typeof x === "string" ? x : JSON.stringify(x)).join(" "));
    try { const xs = args.map((a, k) => mk(kinds[k])(a)), t = performance.now(), v = ${name}(...xs); r.ms = Math.round((performance.now() - t) * 100) / 100; r.got = v === undefined && ${gives} === "void" ? back(xs[0], "") : back(v, ${gives}); } catch (e) { r.err = String(e); }
    console.log = log; r.said = said.join("\\n").slice(0, 600); log("${MARK}" + JSON.stringify(r));
  });
})();
`;

/** The answer with the lines that try it put under it, or null if it cannot be tried. */
export function harness(lang: string, code: string, cases: Case[]): string | null {
  if (!cases.length) return null;
  const list = `[${cases.map((c) => `[${c.args.map((a) => a.json).join(",")}]`).join(",")}]`;
  if (lang === "python3") {
    if (!/^class\s+Solution\b/m.test(code)) return null;
    const named = cases.map((c) => ["", c.args.map((a) => JSON.parse(a.json) as unknown)]);
    return `${PY_HEAD}\n${code}\n${PY}\n_sage(_j.loads(${JSON.stringify(JSON.stringify(named))}))\n`;
  }
  if (lang === "javascript" || lang === "typescript") {
    const fns = [...code.matchAll(/^(?:var|let|const)\s+([\w$]+)\s*=\s*(?:async\s+)?(?:function|\()|^(?:async\s+)?function\s+([\w$]+)/gm)].map((m) => m[1] ?? m[2]).filter((n) => !/^(ListNode|TreeNode|Node)$/.test(n));
    if (!fns.length) return null;
    const name = fns[fns.length - 1], sig = new RegExp(`function\\s+${name.replace(/\$/g, "\\$")}\\s*\\(([^)]*)\\)\\s*:\\s*([^{]+)`).exec(code);
    const clean = (t: string) => t.replace(/\|\s*null|null\s*\||\s|[{}]/g, "");
    const kinds = sig ? splitTop(sig[1]).map((p) => clean(p.split(":")[1] ?? "")) : [...code.matchAll(/@param\s*\{([^}]*(?:\}[^}\s]*)?)\}/g)].map((m) => clean(m[1]));
    const gives = clean(sig?.[2] ?? /@returns?\s*\{([^}]+)\}/.exec(code)?.[1] ?? "");
    const nodes = `${lang === "typescript" ? "// @ts-nocheck\n" : ""}function ListNode(val, next) { this.val = val === undefined ? 0 : val; this.next = next === undefined ? null : next; }\nfunction TreeNode(val, left, right) { this.val = val === undefined ? 0 : val; this.left = left === undefined ? null : left; this.right = right === undefined ? null : right; }\n`;
    return `${nodes}${code}\n${JS(list, name, JSON.stringify(kinds), JSON.stringify(gives))}`;
  }
  return null;
}

export interface Checked { got: string | null; want: string | null; /** null where there is nothing to hold it against. */ pass: boolean | null; /** Right, but in another order. */ loose?: boolean; err?: string; said?: string; ms?: number }
const sorted = (v: unknown): unknown => (Array.isArray(v) ? v.map(sorted).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))) : v);
export function readChecks(stdout: string, cases: Case[]): { checks: (Checked | null)[]; rest: string } {
  const checks: (Checked | null)[] = cases.map(() => null), rest: string[] = [];
  for (const line of stdout.split("\n")) {
    if (!line.startsWith(MARK)) { rest.push(line); continue; }
    try {
      const r = JSON.parse(line.slice(MARK.length)) as { i: number; got?: unknown; err?: string; said?: string; ms?: number }, want = cases[r.i]?.want ?? null;
      const got = r.err ? null : JSON.stringify(r.got ?? null), same = got !== null && got === want;
      const loose = !same && got !== null && want !== null && want.startsWith("[") && JSON.stringify(sorted(JSON.parse(got))) === JSON.stringify(sorted(JSON.parse(want)));
      checks[r.i] = { got, want, pass: r.err ? false : want === null ? null : same || loose, ...(loose ? { loose } : {}), ...(r.err ? { err: r.err } : {}), ...(r.said ? { said: r.said } : {}), ...(r.ms !== undefined ? { ms: r.ms } : {}) };
    } catch { rest.push(line); }
  }
  return { checks, rest: rest.join("\n").trim() };
}
