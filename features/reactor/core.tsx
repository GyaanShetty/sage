"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKey } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight, Timer, HeartPulse, Image as ImageIcon, Brain, Briefcase, CandlestickChart, CheckSquare, Clock3, Dumbbell, Equal, Feather, FileText,
  Eye, GraduationCap, Microscope, PackageCheck, Bug, Mic, Paperclip, Receipt, ScanSearch, Search, Sparkles, TriangleAlert, AudioLines, Wallet, X, type LucideIcon,
} from "lucide-react";
import { PLATES, plateSrc, type Plate } from "@/components/plates";
import { ALIASES, PAGES, pageAt } from "@/features/shell/components/pages";
import { total, type Ate } from "@/core/fitness/food";
import { findHabit } from "@/core/habits";
import { named } from "@/core/products";
import { asArray } from "@/lib/as-array";
import { sayMix } from "@/core/sound";
import { useSound } from "@/features/sound/use-sound";
import { pageScore, readCommand, type Command, type Reading } from "@/lib/command";
import { fmt, TZ, tzDay } from "@/lib/config";
import { notifyDataChanged } from "@/lib/live";
import { readJson, shareJson, warm } from "@/lib/share";
import { sayMeasure } from "@/core/day/log";
import { useFocus } from "@/features/focus/use-focus";
import { sound } from "@/lib/sound";
import { ACTS, READS, VERBS } from "./actions";
import { Dial, slotAt, SLOTS, turnTo } from "./dial";
import { DOING, workOut, type Readout } from "./readouts";
import { recentPages } from "./recent";
import { useTelemetry } from "./use-telemetry";
import "./core.css";

type Kind = "task" | "note" | "memory" | "holding" | "career" | "workout" | "expense" | "research" | "skill" | "file";
interface Hit { kind: Kind; id: string; title: string; subtitle?: string; href: string }
const KIND: Record<Kind, LucideIcon> = {
  task: CheckSquare, note: FileText, memory: Brain, holding: Wallet, career: Briefcase, workout: Dumbbell,
  expense: Receipt, research: Microscope, skill: GraduationCap, file: Paperclip,
};

interface Row { id: string; group: string; icon: LucideIcon; label: string; detail?: string; late?: boolean; up?: boolean | null; run: () => void }
interface Said { ok: boolean; text: string; href?: string }

const post = async (url: string, body: unknown): Promise<{ ok: boolean; result?: string; error?: string }> =>
  fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })
    .then((r) => r.json()).catch(() => ({ ok: false, error: "No connection" }));

const when = (iso: string) => fmt(new Date(iso), { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const CLOSE_MS = 170;
/** What stands in the middle of the ring: a page's own picture, or its group's. */
const SIGHT: Record<string, Plate> = {
  NOW: "coast", WORK: "office", MONEY: "curb", MIND: "rig", SELF: "sun", WORLD: "night", SYSTEM: "console",
  "/morning": "dawn", "/news": "newsroom", "/crowler": "mumbai", "/health": "runner", "/fitness": "runner", "/console": "gauges",
};
const READING: Record<Reading, string> = { about: "Everything on ", if: "Play out: ", split: "Break down: ", teach: "Teach me ", worth: "What you are worth", dates: "What falls due", products: "How the products are", next: "What to do next", off: "What is unusual", week: "How the week went", night: "What it did overnight" };

/**
 * The Core.
 *
 * Everything the app can do, behind one key. It replaces a radial wheel, a
 * full-screen launcher and a command palette that did the same job three ways,
 * two of which used to open on top of each other. The ring is for the hand, the
 * line is for the keyboard, and they are the same thing: typing turns the ring,
 * turning the ring changes what Enter opens.
 */
export default function Core({ steer, onClosed }: { steer: { slot: number; at: number } | null; onClosed: () => void }) {
  const router = useRouter();
  const path = usePathname();
  const box = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const start = useMemo(() => Math.max(0, PAGES.findIndex((p) => p.href === pageAt(path)?.href)), [path]);

  const [turn, setTurn] = useState(() => -SLOTS[start].mid);
  const [held, setHeld] = useState(false);
  const [peek, setPeek] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [cursor, setCursor] = useState(-1);
  const [closing, setClosing] = useState(false);
  const [hits, setHits] = useState<Hit[]>([]);
  const [names, setNames] = useState<{ symbol: string; close: number | null }[]>([]);
  const [coins, setCoins] = useState<{ symbol: string; name: string; price: number; change24h: number }[]>([]);
  const [seeking, setSeeking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [answer, setAnswer] = useState<Readout | null>(null);
  const [doing, setDoing] = useState("");
  const tel = useTelemetry(true);
  const chosen = slotAt(turn);
  const line = q.trim();

  /* ── opening and closing ─────────────────────────────────────────────── */

  const leaving = useRef(false);
  const close = useCallback((then?: () => void) => {
    if (leaving.current) return;
    leaving.current = true;
    setClosing(true);
    window.setTimeout(() => { box.current?.close(); onClosed(); then?.(); }, CLOSE_MS);
  }, [onClosed]);

  useEffect(() => {
    // A real modal: the browser keeps focus in it and puts it back after.
    box.current?.showModal();
    sound.swoosh();
    // On a phone, focusing the line would cover the ring with a keyboard.
    if (window.matchMedia("(pointer: fine)").matches) input.current?.focus();
    else box.current?.focus();
    shareJson("/api/markets", 60_000).then((j) => setCoins(asArray(j?.data))).catch(() => {});
  }, []);

  const go = useCallback((href: string) => {
    sound.blip();
    if (href.startsWith("/api/")) { window.location.href = href; return; }
    warm(href);
    close(() => { if (href !== path) router.push(href); });
  }, [close, path, router]);

  const spin = useCallback((to: number) => {
    setTurn((t) => turnTo(t, ((to % PAGES.length) + PAGES.length) % PAGES.length));
  }, []);

  // A click for each page that goes past the mark.
  const was = useRef(chosen);
  useEffect(() => { if (was.current !== chosen) { was.current = chosen; sound.detent(); } }, [chosen]);

  // Voice asked for a page: let the ring be seen to turn there, then go.
  useEffect(() => {
    if (!steer) return;
    spin(steer.slot);
    const id = window.setTimeout(() => go(PAGES[steer.slot].href), 620);
    return () => window.clearTimeout(id);
  }, [steer, spin, go]);

  // The hand-tracking bus.
  const at = useRef(chosen);
  at.current = chosen;
  useEffect(() => {
    const rotate = (e: Event) => spin(at.current + ((e as CustomEvent<{ steps?: number }>).detail?.steps ?? 0));
    const select = () => go(PAGES[at.current].href);
    const shut = () => close();
    window.addEventListener("sage:nav-rotate", rotate);
    window.addEventListener("sage:nav-select", select);
    window.addEventListener("sage:nav-close", shut);
    return () => {
      window.removeEventListener("sage:nav-rotate", rotate);
      window.removeEventListener("sage:nav-select", select);
      window.removeEventListener("sage:nav-close", shut);
    };
  }, [spin, go, close]);

  /* ── searching ───────────────────────────────────────────────────────── */

  useEffect(() => {
    if (line.length < 2) { setHits([]); setNames([]); setSeeking(false); return; }
    setSeeking(true);
    const ctl = new AbortController();
    const ask = <T,>(url: string): Promise<T[]> =>
      fetch(url, { signal: ctl.signal }).then((r) => r.json()).then((j) => (j?.ok ? asArray<T>(j.data) : [])).catch(() => []);
    const id = window.setTimeout(async () => {
      const symbol = /^[a-z0-9&-]{2,14}$/i.test(line);
      const [mine, nse] = await Promise.all([
        ask<Hit>(`/api/search?q=${encodeURIComponent(line)}`),
        symbol ? ask<{ symbol: string; close: number | null }>(`/api/crowler?q=${encodeURIComponent(line)}`) : [],
      ]);
      if (ctl.signal.aborted) return;
      setHits(mine); setNames(nse); setSeeking(false);
    }, 170);
    return () => { window.clearTimeout(id); ctl.abort(); };
  }, [line]);

  const ranked = useMemo(() => {
    if (!line) return null;
    return PAGES.map((p, i) => ({ p, i, s: pageScore(p, line, ALIASES) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
  }, [line]);
  const matches = useMemo(() => (ranked?.length ? new Set(ranked.map((r) => r.p.href)) : null), [ranked]);
  const best = ranked?.[0]?.i;
  useEffect(() => { if (best !== undefined) spin(best); }, [best, spin]);

  /* ── doing ───────────────────────────────────────────────────────────── */

  const command = useMemo(() => readCommand(line, TZ), [line]);

  const obey = useCallback(async (c: Command) => {
    if (c.kind === "page") return go(c.href);
    if (c.kind === "become") { if (path === "/dashboard") return close(() => window.dispatchEvent(new CustomEvent("sage:become", { detail: c.what }))); return go(`/dashboard?become=${encodeURIComponent(c.what)}`); }
    if (c.kind === "ask") return go(`/chat?ask=${encodeURIComponent(c.text)}`);
    if (c.kind === "sum") {
      await navigator.clipboard?.writeText(String(c.value)).catch(() => {});
      setSaid({ ok: true, text: `${c.value.toLocaleString("en-IN", { maximumFractionDigits: 6 })} copied` });
      return;
    }
    if (c.kind === "read") {
      setBusy(true); setSaid(null); setAnswer(null); setDoing(DOING[c.what]);
      const got = await workOut(c.what, c.text).catch((e: Error) => e);
      setBusy(false); setDoing("");
      if (got instanceof Error) { setSaid({ ok: false, text: got.message }); sound.error(); return; }
      setAnswer(got); sound.success();
      return;
    }
    setBusy(true); setSaid(null);
    let out: Said;
    if (c.kind === "habit") {
      const h = findHabit(tel.habits, c.name);
      if (!h) out = { ok: false, text: tel.habits.length ? `No habit called “${c.name}”` : "No habits to tick yet", href: "/habits" };
      else {
        const r = await post("/api/habits", { action: "tick", id: h.id, on: true, day: tzDay(), name: h.name });
        out = r.ok ? { ok: true, text: `${h.name} done today`, href: "/habits" } : { ok: false, text: r.error ?? "Not saved" };
        if (r.ok) notifyDataChanged("habits");
      }
    } else if (c.kind === "spend") {
      const r = await post("/api/expenses", { amount: c.amount, merchant: c.merchant, category: c.category });
      out = r.ok ? { ok: true, text: `₹${c.amount.toLocaleString("en-IN")} at ${c.merchant}, filed`, href: "/budget" } : { ok: false, text: r.error ?? "Not saved" };
      if (r.ok) notifyDataChanged("expenses");
    } else if (c.kind === "came" || c.kind === "holds") {
      const r = await post("/api/money", c.kind === "came" ? { action: "in", amount: c.amount, from: c.from, kind: c.source } : { action: "balance", amount: c.amount, ...(c.name ? { name: c.name } : {}) });
      out = r.ok ? { ok: true, text: String((r as { data?: { said?: string } }).data?.said ?? "Written down"), href: "/budget" } : { ok: false, text: r.error ?? "Not saved" };
      if (r.ok) notifyDataChanged("money");
    } else if (c.kind === "measure") {
      const [n, of] = sayMeasure(c.what, c.value), r = await post("/api/health", { [c.what]: c.value });
      out = r.ok ? { ok: true, text: `${n} ${of}, in`, href: "/health" } : { ok: false, text: r.error ?? "Not saved" };
      if (r.ok) notifyDataChanged("health");
    } else if (c.kind === "ate") {
      const r = await post("/api/fitness", { ate: c.text }), d = (r as { data?: { added?: Ate[]; items?: Ate[] } }).data, sum = total(d?.items ?? []);
      out = r.ok ? { ok: true, text: `${(d?.added ?? []).map((x) => x.name).join(", ")}, in. ${sum.kcal.toLocaleString("en-IN")} kcal and ${Math.round(sum.protein)} g of protein today`, href: "/fitness?see=food" } : { ok: false, text: r.error ?? "Not saved", href: "/fitness?see=food" };
      if (r.ok) notifyDataChanged("health");
    } else if (c.kind === "sound") {
      const s = useSound.getState(), a = c.ask;
      if (a.do === "play") { await s.play(a.mix); const why = useSound.getState().said; out = why ? { ok: false, text: why, href: "/sound" } : { ok: true, text: `Playing ${sayMix(a.mix)}`, href: "/sound" }; }
      else if (a.do === "stop") { s.stop(); out = { ok: true, text: "Quiet", href: "/sound" }; }
      else { s.sleepIn(a.minutes); out = { ok: true, text: `Everything stops in ${a.minutes} minutes`, href: "/sound" }; }
    } else if (c.kind === "focus") {
      const list = ((await readJson("/api/study").catch(() => null))?.data?.subjects ?? []) as { id: string; name: string }[], hit = c.on ? findHabit(list, c.on) : null;
      useFocus.getState().start(c.minutes, hit?.id, hit?.name ?? c.on);
      out = { ok: true, text: `${c.minutes} minutes${hit ? `, logged to ${hit.name} at the end` : c.on ? ` on ${c.on}` : ""}`, href: "/study" };
    } else if (c.kind === "watch") {
      const known = asArray<{ symbol: string }>((await shareJson(`/api/crowler?q=${encodeURIComponent(c.symbol)}`, 60_000).catch(() => null))?.data);
      if (!known.some((x) => x.symbol === c.symbol)) out = { ok: false, text: known.length ? `No ${c.symbol} on the NSE. Did you mean ${known.slice(0, 3).map((x) => x.symbol).join(", ")}?` : `No ${c.symbol} on the NSE`, href: "/crowler" };
      else {
        const r = await post("/api/company", { symbol: c.symbol, on: true });
        out = r.ok ? { ok: true, text: `Watching ${c.symbol}`, href: `/crowler?s=${encodeURIComponent(c.symbol)}` } : { ok: false, text: r.error ?? "Not saved" };
        if (r.ok) notifyDataChanged("stocks");
      }
    } else if (c.kind === "move" || c.kind === "work") {
      const list = tel.registers?.products ?? [], hit = named(list, c.text);
      if (!hit) out = { ok: false, text: list.length ? `Which product? You have ${list.slice(0, 4).map((p) => p.name).join(", ")}` : "No products yet", href: list.length ? "/products" : "/products?add=1" };
      else if (c.kind === "work" && !hit.rest) out = { ok: false, text: `Say what it is: ${c.what === "issue" ? "bug in" : "idea for"} ${hit.of.name.toLowerCase()} …` };
      else {
        const r = await post("/api/products", c.kind === "work" ? { action: "work", product: hit.of.id, what: c.what, title: hit.rest, lane: c.what === "issue" ? "now" : "next" } : { action: "move", product: hit.of.id, reason: c.reason, qty: c.qty, price: c.price ?? undefined });
        const did = c.kind === "work" ? `On ${hit.of.name}'s board` : `${c.qty} ${hit.of.name} ${{ sale: "sold", restock: "in", return: "back", count: "counted" }[c.reason]}`;
        out = r.ok ? { ok: true, text: did, href: `/products?p=${hit.of.id}` } : { ok: false, text: r.error ?? "Not saved" };
        if (r.ok) notifyDataChanged("products");
      }
    } else if (c.kind === "touch") {
      const list = ((await readJson("/api/upkeep?side=people").catch(() => null))?.data ?? []) as { id: string; name: string }[], hit = named(list, c.name)?.of;
      const r = hit ? await post("/api/upkeep?side=people", { action: "mark", id: hit.id, on: true }) : null;
      out = !hit ? { ok: false, text: list.length ? `No one called ${c.name} on your list` : "No one on your list yet", href: "/people" } : r?.ok ? { ok: true, text: `Spoke to ${hit.name} today`, href: "/people" } : { ok: false, text: r?.error ?? "Not saved" };
      if (r?.ok) notifyDataChanged("people");
    } else if (c.kind === "journal") {
      const r = await post("/api/journal", { text: c.text });
      out = r.ok ? { ok: true, text: "In today's journal", href: "/workspace?tab=journal" } : { ok: false, text: r.error ?? "Not saved" };
      if (r.ok) notifyDataChanged("notes");
    } else {
      const [name, args, href] = c.kind === "task" ? ["create_task", { title: c.title, dueAt: c.at }, "/workspace"] as const
        : c.kind === "remind" ? ["create_reminder", { text: c.text, remindAt: c.at }, "/calendar"] as const
          : ["create_note", { text: c.text }, "/workspace?tab=notes"] as const;
      const r = await post("/api/voice/tool", { name, args });
      out = r.ok ? { ok: true, text: r.result ?? "Done", href } : { ok: false, text: r.error ?? "Not saved" };
      if (r.ok) notifyDataChanged(c.kind === "note" ? "notes" : "tasks");
    }
    setBusy(false); setSaid(out);
    if (out.ok) { setQ(""); setCursor(-1); sound.success(); } else sound.error();
    input.current?.focus();
  }, [go, tel.habits, tel.registers]);

  const act = useCallback((a: (typeof ACTS)[number]) => {
    if (!a.stay) { sound.key(); close(() => { a.run(); }); return; }
    const text = a.run();
    sound.key(); setQ(""); setCursor(-1);
    if (text) setSaid({ ok: true, text });
  }, [close]);

  /** Do what an answer offers to do next. */
  const follow = useCallback(async (then: NonNullable<Readout["then"]>) => {
    setBusy(true); setSaid(null);
    const out = await then.run().catch((e: Error): Said => ({ ok: false, text: e.message }));
    setBusy(false); setSaid(out);
    if (out.ok) { setAnswer(null); setQ(""); sound.success(); notifyDataChanged("tasks"); } else sound.error();
  }, []);

  const look = useCallback((words: string) => { setQ(words); const c = readCommand(words, TZ); if (c) void obey(c); }, [obey]);

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    if (!line) {
      for (const n of tel.needs.slice(0, 7)) out.push({ id: n.id, group: "Needs you", icon: TriangleAlert, label: n.text, detail: n.detail, late: n.late, run: () => go(n.href) });
      for (const x of READS) out.push({ id: x.line, group: "Ask it", icon: x.icon, label: x.label, detail: x.hint, run: () => look(x.line) });
      for (const href of recentPages().filter((h) => h !== path).slice(0, 4)) {
        const p = PAGES.find((x) => x.href === href);
        if (p) out.push({ id: `r-${href}`, group: "Lately", icon: p.icon, label: p.label, detail: tel.readings[href]?.value ?? p.hint, late: tel.readings[href]?.late, run: () => go(href) });
      }
      for (const a of ACTS) out.push({ id: a.id, group: "Controls", icon: a.icon, label: a.label, detail: a.hint, run: () => act(a) });
      return out;
    }

    if (command) {
      const [icon, label, detail]: [LucideIcon, string, string | undefined] =
        command.kind === "task" ? [CheckSquare, `Add task: ${command.title}`, command.at ? when(command.at) : "no date"]
          : command.kind === "remind" ? [Clock3, `Remind you: ${command.text}`, when(command.at)]
            : command.kind === "note" ? [FileText, `Save note: ${command.text}`, undefined]
              : command.kind === "spend" ? [Receipt, `File ₹${command.amount.toLocaleString("en-IN")} at ${command.merchant}`, command.category]
                : command.kind === "came" ? [Wallet, `₹${command.amount.toLocaleString("en-IN")} came in${command.from ? `, ${command.from.toLowerCase()}` : ""}`, "income"]
                : command.kind === "holds" ? [Wallet, `₹${command.amount.toLocaleString("en-IN")} is what’s in ${command.name || "the bank"}`, "balance"]
                : command.kind === "measure" ? [HeartPulse, sayMeasure(command.what, command.value).join(" "), "today"]
                : command.kind === "become" ? [ImageIcon, `Turn the picture into ${command.what}`, "on Home"]
                : command.kind === "sound" ? [AudioLines, command.ask.do === "play" ? `Play ${sayMix(command.ask.mix)}` : command.ask.do === "stop" ? "Stop the sound" : `Stop everything in ${command.ask.minutes} minutes`, "sound"]
                : command.kind === "focus" ? [Timer, `Focus for ${command.minutes} minutes`, command.on || undefined]
                : command.kind === "habit" ? [CheckSquare, `Tick off ${findHabit(tel.habits, command.name)?.name ?? command.name}`, "today"]
                  : command.kind === "sum" ? [Equal, command.value.toLocaleString("en-IN", { maximumFractionDigits: 6 }), "copy"]
                    : command.kind === "touch" ? [CheckSquare, `Spoke to ${command.name}`, "today"]
                    : command.kind === "ask" ? [Sparkles, `Ask: ${command.text}`, undefined]
                      : command.kind === "journal" ? [Feather, `Write in the journal: ${command.text}`, "today"]
                        : command.kind === "watch" ? [Eye, `Watch ${command.symbol}`, "NSE"]
                          : command.kind === "work" ? [Bug, `${command.what === "issue" ? "Issue" : "Idea"}: ${named(tel.registers?.products ?? [], command.text)?.rest || command.text}`, named(tel.registers?.products ?? [], command.text)?.of.name ?? "which product?"]
                            : command.kind === "move" ? [PackageCheck, `${{ sale: "Sold", restock: "Came in", return: "Came back", count: "Counted" }[command.reason]}: ${command.qty} ${named(tel.registers?.products ?? [], command.text)?.of.name ?? command.text}`, command.price ? `₹${Math.round(command.price).toLocaleString("en-IN")} each` : undefined]
                              : command.kind === "page" ? [ArrowUpRight, line, "open"]
                        : command.kind === "read" ? [ScanSearch, READING[command.what] + command.text, "here"] : [ArrowUpRight, line, undefined];
      out.push({ id: "command", group: "Do", icon, label, detail, run: () => void obey(command) });
    }
    const word = line.toLowerCase();
    for (const { p } of (ranked ?? []).slice(0, 6)) out.push({ id: `p-${p.href}`, group: "Pages", icon: p.icon, label: p.label, detail: tel.readings[p.href]?.value ?? p.hint, late: tel.readings[p.href]?.late, run: () => go(p.href) });
    for (const c of coins.filter((c) => `${c.symbol} ${c.name}`.toLowerCase().includes(word)).slice(0, 3)) {
      out.push({ id: `c-${c.symbol}`, group: "Prices", icon: CandlestickChart, label: `${c.symbol}  $${c.price.toLocaleString()}`, detail: `${c.change24h >= 0 ? "+" : "−"}${Math.abs(c.change24h).toFixed(1)}%`, up: c.change24h >= 0, run: () => go("/markets") });
    }
    for (const s of names.slice(0, 4)) out.push({ id: `s-${s.symbol}`, group: "Prices", icon: ScanSearch, label: s.symbol, detail: s.close === null ? "NSE" : `₹${s.close.toLocaleString("en-IN")}`, run: () => go(`/crowler?s=${encodeURIComponent(s.symbol)}`) });
    for (const h of hits.slice(0, 9)) out.push({ id: `h-${h.kind}-${h.id}`, group: "Yours", icon: KIND[h.kind] ?? FileText, label: h.title, detail: h.subtitle ?? h.kind, run: () => go(h.href) });
    if (command?.kind !== "read") for (const x of READS.filter((x) => `${x.label} ${x.words}`.toLowerCase().includes(word))) out.push({ id: x.line, group: "Ask it", icon: x.icon, label: x.label, detail: x.hint, run: () => look(x.line) });
    for (const a of ACTS.filter((a) => `${a.label} ${a.words}`.toLowerCase().includes(word))) out.push({ id: a.id, group: "Controls", icon: a.icon, label: a.label, detail: a.hint, run: () => act(a) });
    if (command?.kind !== "ask") out.push({ id: "ask", group: "Ask", icon: Sparkles, label: `Ask SAGE: ${line}`, run: () => go(`/chat?ask=${encodeURIComponent(line)}`) });
    return out;
  }, [line, tel, path, command, ranked, coins, names, hits, go, act, obey, look]);

  const sel = line ? Math.min(Math.max(cursor, 0), rows.length - 1) : Math.min(cursor, rows.length - 1);
  useEffect(() => { list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" }); }, [sel]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || answer) return;
    if (sel >= 0) rows[sel]?.run(); else go(PAGES[chosen].href);
  };
  const keys = (e: ReactKey) => {
    const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (by) { e.preventDefault(); setCursor(Math.max(line ? 0 : -1, Math.min(rows.length - 1, sel + by))); return; }
    if (line) return;
    const round = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (round) { e.preventDefault(); setCursor(-1); spin(chosen + round); }
  };

  const wheel = useRef(0);
  const onWheel = (e: React.WheelEvent) => {
    // A trackpad sends a stream of small steps; a page for each would spin it
    // through the whole ring in one flick.
    wheel.current += e.deltaY;
    const by = Math.trunc(wheel.current / 90);
    if (by) { wheel.current -= by * 90; spin(chosen + by); }
  };

  const shown = PAGES[peek ?? chosen];
  const read = tel.readings[shown.href];
  const plate = SIGHT[shown.href] ?? SIGHT[shown.group];

  return (
    <dialog
      ref={box} className="core" data-closing={closing || undefined} tabIndex={-1} aria-label="Core"
      onCancel={(e) => { e.preventDefault(); if (answer || line) { setAnswer(null); setQ(""); setCursor(-1); } else close(); }}
      onKeyDown={keys}
    >
      <div className="core-in">
        <form className="core-line" onSubmit={submit} role="search">
          <span className="core-caret" aria-hidden>{busy ? <i className="spin-b" /> : <Search size={18} strokeWidth={1.7} />}</span>
          <input
            ref={input} value={q} onChange={(e) => { setQ(e.target.value); setCursor(line ? sel : 0); setSaid(null); setAnswer(null); }}
            placeholder="Go anywhere, find anything, or say what to do" aria-label="Command"
            role="combobox" aria-expanded="true" aria-controls="core-rows" aria-activedescendant={sel >= 0 ? `core-${sel}` : undefined}
            autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="go"
          />
          <button type="button" className="core-b" onClick={() => act(ACTS[0])} aria-label="Talk to SAGE" title="Talk to SAGE"><Mic size={17} aria-hidden /></button>
          <button type="button" className="core-b" onClick={() => close()} aria-label="Close" title="Close (Esc)"><X size={17} aria-hidden /></button>
        </form>

        <div className="core-ring" onWheel={onWheel}>
          <div className="core-disc" data-held={held || undefined}>
            <Dial
              turn={turn} chosen={chosen} matches={matches} readings={tel.readings} here={pageAt(path)?.href ?? ""}
              onPeek={setPeek} onOpen={(i) => go(PAGES[i].href)}
              onTurn={(t, settle) => { setHeld(!settle); setTurn(settle ? turnTo(t, slotAt(t)) : t); }}
            />
            <button type="button" className="core-eye" aria-label={`Open ${shown.label}`} onClick={() => go(shown.href)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
              <img key={plate} src={plateSrc(plate)} alt="" style={{ objectPosition: PLATES[plate].at }} />
              <span className="core-val">{read?.value ?? shown.hint ?? shown.label}</span>
            </button>
          </div>
        </div>

        <div className="core-side">
          <div className="core-verbs">
            {VERBS.map((v) => (
              <button key={v.word} type="button" title={v.example} onClick={() => { setQ(v.word); setSaid(null); setAnswer(null); sound.key(); input.current?.focus(); }}>
                {v.label}
              </button>
            ))}
          </div>
          <p className={`core-said${said || doing ? "" : " idle"}${said && !said.ok ? " bad" : ""}`} role="status">
            {doing ? doing : said ? <>{said.text}{said.href && <button type="button" onClick={() => go(said.href!)}>Open</button>}</> : VERBS.find((v) => line && v.word.startsWith(line.toLowerCase()))?.example ?? "Try: task call mum friday 6pm"}
          </p>
          {answer ? <Answer a={answer} busy={busy} go={go} follow={follow} /> : <div className="core-rows" id="core-rows" role="listbox" aria-label="Results" ref={list}>
            {rows.map((r, i) => (
              <div key={r.id} role="presentation">
                {r.group !== rows[i - 1]?.group && <p className="core-h" role="presentation">{r.group}</p>}
                <div
                  id={`core-${i}`} role="option" aria-selected={i === sel} className={`core-row${r.late ? " late" : ""}`}
                  style={{ "--i": Math.min(i, 16) } as React.CSSProperties} onPointerMove={() => { if (sel !== i) setCursor(i); }} onClick={r.run}
                >
                  <r.icon size={15} strokeWidth={1.6} aria-hidden />
                  <span>{r.label}</span>
                  {r.detail && <em className={r.up === undefined || r.up === null ? undefined : r.up ? "up" : "down"}>{r.detail}</em>}
                </div>
              </div>
            ))}
            {seeking && <p className="core-h"><i className="spin-b" aria-hidden /> Looking through your things</p>}
          </div>}
        </div>
      </div>
    </dialog>
  );
}

/** What came back, in the space the list was in. */
function Answer({ a, busy, go, follow }: { a: Readout; busy: boolean; go: (href: string) => void; follow: (then: NonNullable<Readout["then"]>) => void }) {
  let i = 0;
  return (
    <section className="core-ans" aria-live="polite">
      <h2>{a.title}</h2>
      {a.from && <p className="core-from">{a.from}</p>}
      {a.parts.filter((p) => p.lines.length).map((p, n) => (
        <div key={p.h ?? n}>
          {p.h && <h3>{p.h}</h3>}
          <ul>
            {p.lines.map((l, k) => {
              const inside = <>{l.tag && <i>{l.tag}</i>}<span>{l.text}{l.detail && <em>{l.detail}</em>}</span></>;
              return (
                <li key={k} className={l.down ? "down" : undefined} style={{ "--i": Math.min(i++, 20) } as React.CSSProperties}>
                  {l.href ? <button type="button" onClick={() => go(l.href!)}>{inside}</button> : <div>{inside}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      {a.then && <button type="button" className="core-then" disabled={busy} onClick={() => follow(a.then!)}>{busy ? <i className="spin-b" /> : null}{a.then.label}</button>}
    </section>
  );
}
