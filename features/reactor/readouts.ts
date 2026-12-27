"use client";

import type { Dossier, DossierEntry } from "@/core/dossier";
import type { Simulation } from "@/core/simulate";
import type { Anomaly } from "@/core/anomaly";
import type { LifeReport } from "@/core/report/life";
import type { NightReport } from "@/core/night/shift";
import type { Reading } from "@/lib/command";
import { asArray } from "@/lib/as-array";
import { fmt, tzDay } from "@/lib/config";
import { rupees } from "@/lib/money";
import type { Registers } from "@/core/registers";
import type { Register } from "@/core/assets";

/** One line of an answer. `tag` sits to its left, `href` makes it a way in. */
export interface Line { text: string; detail?: string; tag?: string; href?: string; down?: boolean }
export interface Part { h?: string; lines: Line[] }
export interface Readout {
  title: string;
  /** What it rests on, said small. */
  from?: string;
  parts: Part[];
  /** One thing it can go on to do. */
  then?: { label: string; run: () => Promise<{ ok: boolean; text: string; href?: string }> };
}

/** What it is doing while you wait. */
export const DOING: Record<Reading, string> = {
  about: "Reading your mail, notes, calendar and memory",
  if: "Playing it out against your money, time and goals",
  split: "Breaking it down",
  teach: "Finding the lesson",
  worth: "Opening the vault",
  dates: "Reading the dates",
  products: "Looking at each one",
  next: "Weighing what is open against the hour",
  off: "Comparing this week with your usual",
  week: "Fetching the last report",
  night: "Fetching last night's work",
};

/** Two minutes: a model may think for one, and the server gives up before this. */
const ask = async <T,>(url: string, body?: unknown): Promise<T> => {
  const r = await fetch(url, {
    signal: AbortSignal.timeout(120_000), cache: "no-store",
    ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) } : {}),
  }).catch(() => { throw new Error("No connection"); });
  const j = await r.json().catch(() => null);
  if (!j?.ok) throw new Error(j?.error === "no model" ? "This needs an AI key. Add one in Settings." : j?.error ?? "That did not come back");
  return j.data as T;
};

const day = (iso?: string | null) => (iso && !Number.isNaN(Date.parse(iso)) ? fmt(iso, { day: "numeric", month: "short", year: tzDay(iso).slice(0, 4) === tzDay().slice(0, 4) ? undefined : "numeric" }) : undefined);
const plain = (xs: unknown): Line[] => asArray<string>(xs).filter(Boolean).map((text) => ({ text }));

const SOURCES: [DossierEntry["source"], string][] = [
  ["calendar", "Calendar"], ["mail", "Mail"], ["career", "Applications"], ["memory", "What SAGE remembers"], ["note", "Notes"], ["decision", "Decisions"],
];

export async function workOut(what: Reading, text: string): Promise<Readout> {
  if (what === "about") {
    const d = await ask<Dossier>(`/api/dossier?q=${encodeURIComponent(text)}`);
    const found = asArray<DossierEntry>(d.entries);
    return {
      title: d.empty ? `Nothing on ${d.subject}` : d.subject,
      from: d.empty ? "Not in your mail, notes, calendar, memory, applications or decisions." : [`${found.length} thing${found.length === 1 ? "" : "s"}`, day(d.lastSeen) && `last seen ${day(d.lastSeen)}`].filter(Boolean).join(", "),
      parts: SOURCES.map(([s, h]) => ({ h, lines: found.filter((e) => e.source === s).map((e) => ({ text: e.title, detail: e.detail, tag: day(e.at), href: e.href })) })),
    };
  }
  if (what === "if") {
    const s = await ask<Simulation>("/api/simulate", { question: text });
    const knows = asArray<string>(s.grounded);
    return {
      title: s.lean, from: knows.length ? `Worked from your ${knows.join(", ")}` : "Nothing of yours on file bears on this",
      parts: [
        { lines: plain([s.reading]) },
        { h: "If you do", lines: asArray<Simulation["ifYouDo"][number]>(s.ifYouDo).map((x) => ({ tag: x.horizon, text: x.effect })) },
        { h: "If you don't", lines: plain(s.ifYouDont) },
        { h: "It turns on", lines: plain(s.hinges) },
        { h: "Not known", lines: plain(s.unknowns) },
      ],
    };
  }
  if (what === "split") {
    const steps = asArray<{ title: string; minutes: number }>((await ask<{ subtasks: unknown }>("/api/task/plan", { action: "breakdown", title: text })).subtasks);
    const all = steps.reduce((n, s) => n + (s.minutes || 0), 0);
    return {
      title: text, from: `${steps.length} steps, about ${all >= 90 ? `${Math.round(all / 30) / 2} hours` : `${all} minutes`}`,
      parts: [{ lines: steps.map((s, i) => ({ tag: String(i + 1), text: s.title, detail: `${s.minutes} min` })) }],
      then: {
        label: "Add them all as tasks",
        // The steps shown are the steps added. Asking again would write different ones.
        run: async () => {
          const out = await Promise.all(steps.map((s) => ask("/api/task", { title: s.title }).then(() => true, () => false)));
          const n = out.filter(Boolean).length;
          return n === steps.length ? { ok: true, text: `${n} tasks added`, href: "/workspace" } : { ok: false, text: `${n} of ${steps.length} added. Try the rest by hand.` };
        },
      },
    };
  }
  if (what === "next") {
    const d = await ask<{ empty?: boolean; reason: string; task?: { id: string; title: string }; minutes?: number }>("/api/task/plan", { action: "next" });
    if (d.empty || !d.task) return { title: "Nothing open", parts: [{ lines: [{ text: "There is no task waiting on you." }] }] };
    const id = d.task.id, title = d.task.title;
    return {
      title, from: d.minutes ? `Give it ${d.minutes} minutes` : undefined, parts: [{ lines: plain([d.reason]) }],
      then: {
        label: "It's done",
        run: async () => {
          const r = await fetch(`/api/task/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ status: "done" }) }).catch(() => null);
          return r?.ok ? { ok: true, text: `${title}, done`, href: "/workspace" } : { ok: false, text: "Not saved" };
        },
      },
    };
  }
  if (what === "off") {
    const list = asArray<Anomaly>((await ask<{ anomalies: unknown }>("/api/anomaly")).anomalies);
    return list.length
      ? { title: `${list.length} thing${list.length === 1 ? " is" : "s are"} unusual`, from: "Against your own last few weeks", parts: [{ lines: list.map((a) => ({ text: a.subject, detail: a.detail, href: a.href, tag: a.direction === "up" ? "up" : "down" })) }] }
      : { title: "Nothing unusual", from: "Steps, sleep, spending and work are where they normally are, or there is too little to tell yet.", parts: [] };
  }
  if (what === "teach") {
    // The course is long and only wanted here, so it comes when it is asked for.
    const [{ LESSONS, lessonAt }, { lookUp }, regs] = await Promise.all([import("@/core/school/course"), import("@/core/school/lookup"), ask<Registers>("/api/registers").catch(() => null)]);
    const q = text.trim(), { term, lesson } = q ? lookUp(q) : { term: undefined, lesson: lessonAt(regs?.school?.next?.id ?? LESSONS[0].id) };
    if (!lesson && !term) return { title: `Nothing on ${text}`, from: "The school covers shares, funds, reading a company, charts, risk, tax and options.", parts: [{ lines: [{ text: "Open the course", href: "/learn" }, { text: "Look through the words", href: "/learn?tab=words" }, { text: "Ask SAGE instead", href: `/chat?ask=${encodeURIComponent(`Explain ${text}`)}` }] }] };
    return {
      title: term && q ? term.w : lesson!.title,
      from: !q && regs?.school ? `${regs.school.learned} of ${regs.school.total} learned${regs.school.due ? `, ${regs.school.due} due again` : ""}` : undefined,
      parts: [
        ...(term && q ? [{ lines: plain([term.m]) }] : []),
        ...(lesson ? [{ h: term && q ? lesson.title : undefined, lines: plain(lesson.say.slice(0, 2)) }, { lines: [{ text: lesson.bench ? "Open the lesson and try it" : "Open the lesson", href: `/learn?l=${lesson.id}` }] }] : []),
      ],
    };
  }
  if (what === "worth") {
    const { register: r } = await ask<{ register: Register }>("/api/assets");
    if (!r.items.length && !r.shares.count) return { title: "Nothing on the books yet", from: "Put in what you own and owe once, and this adds it up every day.", parts: [{ lines: [{ text: "Add the first thing", href: "/assets?add=1" }] }] };
    const { GROUPS } = await import("@/core/assets");
    return {
      title: rupees(r.net, 0), from: `${rupees(r.own, 0)} owned, ${rupees(r.owed, 0)} owed`,
      parts: [
        { h: "Where it is", lines: GROUPS.filter((g) => r.byGroup[g.id] && g.id !== "cover" && g.id !== "regular").map((g) => ({ tag: g.title, text: rupees(Math.abs(r.byGroup[g.id]), 0), down: g.id === "owed", href: "/assets" })) },
        { h: "Every month", lines: r.monthly ? [{ text: `${rupees(r.monthly, 0)} leaves in EMIs, premiums and subscriptions`, href: "/assets" }] : [] },
      ],
    };
  }
  if (what === "dates" || what === "products") {
    const r = await ask<Registers>("/api/registers");
    if (what === "dates") {
      const list = r.vault?.dates ?? [], late = list.filter((d) => d.late).length;
      return list.length
        ? { title: `${list.length} date${list.length === 1 ? "" : "s"} ahead`, from: late ? `${late} already past` : "Nothing has been missed", parts: [{ lines: list.map((d) => ({ tag: d.say, text: `${d.name}, ${d.what}`, detail: d.amount ? rupees(d.amount, 0) : undefined, href: "/assets", down: d.late })) }] }
        : { title: "Nothing falls due", from: "Renewals, warranties, services, EMIs and bills show up here once they are on the books.", parts: [{ lines: [{ text: "Open the vault", href: "/assets" }] }] };
    }
    const list = r.products ?? [], bad = list.filter((p) => p.up === false);
    return list.length
      ? {
        title: bad.length ? `${bad.map((p) => p.name).join(" and ")} ${bad.length === 1 ? "is" : "are"} down` : "Nothing is down", from: `${list.length} product${list.length === 1 ? "" : "s"}, ${list.reduce((a, p) => a + p.open, 0)} things to do`,
        parts: [{ lines: list.map((p) => ({ tag: p.up === null ? p.stage : p.up ? "up" : "down", text: p.name, detail: [p.flags.map((f) => f.text).join(", "), p.now && `now: ${p.now}`, p.sold30 && `${p.sold30} sold this month`].filter(Boolean).join(" · ") || "Nothing waiting", href: `/products?p=${p.id}`, down: p.flags.some((f) => f.late) })) }],
      }
      : { title: "Nothing on the bench", from: "Add an app, a shop item or a service and it gets a board, sales and an uptime check.", parts: [{ lines: [{ text: "Add a product", href: "/products?add=1" }] }] };
  }
  if (what === "week") {
    const [r] = asArray<LifeReport>(await ask("/api/report"));
    const write = { label: r ? "Write a new one" : "Write it now", run: async () => { const n = await ask<LifeReport>("/api/report", { days: 7 }); return { ok: true, text: n.headline }; } };
    if (!r) return { title: "No report yet", from: "One is written each week, once there is a week to write about.", parts: [], then: write };
    const s = r.signals;
    return {
      title: r.headline, from: `The ${r.period} days to ${day(r.generatedAt)}`,
      parts: [
        { h: "Counted", lines: [
          { tag: String(s.tasks.done), text: "tasks finished", detail: `${s.tasks.overdue} late` },
          { tag: String(s.health.workouts), text: "workouts" },
          { tag: rupees(s.money.spend, 0), text: "spent" },
        ] },
        { h: "Moved", lines: plain(r.moved) },
        { h: "Slipping", lines: plain(r.slipping).map((l) => ({ ...l, down: true })) },
        { h: "Connected", lines: plain(r.patterns) },
        { h: "This week", lines: asArray<LifeReport["recommendations"][number]>(r.recommendations).map((x) => ({ text: x.title, detail: x.action })) },
      ],
      then: write,
    };
  }
  const n = (await ask<{ report: NightReport | null }>("/api/night")).report;
  if (!n) return { title: "No night shift yet", from: "It runs once a night and leaves what it did here.", parts: [] };
  return {
    title: n.quiet ? "A quiet night" : n.greeting, from: day(n.ranAt),
    parts: ([["answered", "Answered"], ["prepared", "Got ready"], ["noticed", "Noticed"]] as const).map(([k, h]) => ({ h, lines: asArray<NightReport["items"][number]>(n.items).filter((i) => i.kind === k).map((i) => ({ text: i.title, detail: i.body, href: i.href })) })),
  };
}
