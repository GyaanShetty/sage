"use client";

import { useEffect, useState } from "react";
import { invalidate, shareJson } from "@/lib/share";
import { asArray } from "@/lib/as-array";
import type { Pulse } from "@/core/ops/pulse-read";
import type { Home } from "@/core/home/read";
import type { HabitState } from "@/core/habits";
import type { Overview } from "@/core/crowler";

/**
 * What each page would say if you opened it.
 *
 * Every figure comes from an endpoint that page already uses, through the
 * shared request layer, and each one fails alone: a reading that did not
 * arrive is a page with no figure beside it, never a zero.
 */

export interface Reading { value: string; late?: boolean }
export interface Need { id: string; text: string; detail?: string; href: string; late: boolean }

export interface Telemetry {
  readings: Record<string, Reading>;
  needs: Need[];
  /** 0 to 1, for the gauges. Null is not known. */
  gauges: { tasks: number | null; habits: number | null; breadth: number | null; budget: number | null };
  home: Home | null;
  habits: HabitState[];
  overview: Overview | null;
  pulse: Pulse | null;
  settled: boolean;
}

const BLANK: Telemetry = {
  readings: {}, needs: [], gauges: { tasks: null, habits: null, breadth: null, budget: null },
  home: null, habits: [], overview: null, pulse: null, settled: false,
};

const FRESH = 60_000;
type Coin = { symbol: string; price: number; change24h: number };
type Desk = { openTasks: number; events: number; notes: number; memories: number; exam: { subject?: string; days?: number } | null };
type Budget = { status: { totalBudget: number; totalSpent: number; leftToSpend: number } | null };
type Leet = { stats: { streak: number; todaySolved: number } | null };

const signed = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}%`;
const rupees = (n: number) => `${n < 0 ? "−" : ""}₹${Math.abs(Math.round(n)).toLocaleString("en-IN")}`;

async function read<T>(url: string): Promise<T | null> {
  const j = await shareJson(url, FRESH).catch(() => null);
  return j?.ok ? (j.data as T) : null;
}

export function assemble(
  home: Home | null, habits: HabitState[] | null, overview: Overview | null, coins: Coin[] | null,
  pulse: Pulse | null, desk: Desk | null, budget: Budget | null, leet: Leet | null,
): Omit<Telemetry, "settled"> {
  const r: Record<string, Reading> = {};
  const needs: Need[] = [];

  if (home) {
    const { overdue, dueToday } = home.day;
    r["/workspace"] = overdue ? { value: `${overdue} late`, late: true } : { value: dueToday ? `${dueToday} due` : `${home.tasks.length} open` };
    for (const t of home.tasks.filter((t) => t.dueAt && Date.parse(t.dueAt) < Date.now()).slice(0, 3)) {
      needs.push({ id: `task-${t.id}`, text: t.title, detail: "late", href: "/workspace", late: true });
    }
  }
  if (habits?.length) {
    const done = habits.filter((h) => h.today).length;
    r["/habits"] = { value: `${done} of ${habits.length}` };
    for (const h of habits.filter((x) => x.atRisk).slice(0, 2)) {
      needs.push({ id: `habit-${h.id}`, text: `${h.name}, ${h.streak} ${h.unit}s running`, detail: "not yet today", href: "/habits", late: false });
    }
  }
  const b = overview?.breadth;
  if (b) r["/crowler"] = { value: `${b.up}▲ ${b.down}▼` };
  const btc = coins?.find((c) => c.symbol === "BTC") ?? coins?.[0];
  if (btc) r["/markets"] = { value: `${btc.symbol} ${signed(btc.change24h)}` };
  if (desk) {
    r["/calendar"] = { value: desk.events ? `${desk.events} today` : "clear" };
    r["/memory"] = { value: desk.memories.toLocaleString("en-IN") };
    if (desk.exam?.days !== undefined) r["/exam"] = { value: `${desk.exam.days} days`, late: desk.exam.days <= 3 };
  }
  if (budget?.status) r["/budget"] = { value: `${rupees(budget.status.leftToSpend)} left`, late: budget.status.leftToSpend < 0 };
  if (leet?.stats) r["/code"] = { value: `${leet.stats.streak} day streak` };
  if (pulse) {
    const down = pulse.lines.filter((l) => l.state === "down");
    r["/pulse"] = down.length ? { value: `${down.length} down`, late: true } : { value: "all well" };
    for (const l of down) needs.push({ id: `pulse-${l.key}`, text: `${l.label}: ${l.value.toLowerCase()}`, detail: l.fix?.label ?? "look", href: l.fix?.href ?? "/pulse", late: true });
  }

  const done = home?.doneToday.length ?? 0;
  const load = home ? done + home.day.overdue + home.day.dueToday : 0;
  return {
    readings: r, needs, home, habits: habits ?? [], overview, pulse,
    gauges: {
      tasks: home ? (load ? done / load : 1) : null,
      habits: habits?.length ? habits.filter((h) => h.today).length / habits.length : null,
      breadth: b?.total ? b.up / b.total : null,
      budget: budget?.status?.totalBudget ? Math.min(1, budget.status.totalSpent / budget.status.totalBudget) : null,
    },
  };
}

/** Reads when `active`, and again each minute it stays that way. */
export function useTelemetry(active: boolean): Telemetry {
  const [state, setState] = useState<Telemetry>(BLANK);

  useEffect(() => {
    if (!active) return;
    let live = true;
    const load = async () => {
      if (document.hidden) return;
      const got = await Promise.all([
        read<Home>("/api/home"), read<HabitState[]>("/api/habits"), read<Overview>("/api/crowler?limit=12"),
        read<Coin[]>("/api/markets").then((c) => (c ? asArray<Coin>(c) : null)),
        read<Pulse>("/api/pulse"), read<Desk>("/api/desk"), read<Budget>("/api/budget"), read<Leet>("/api/leetcode"),
      ]);
      if (live) setState({ ...assemble(...got), settled: true });
    };
    void load();
    const id = setInterval(load, FRESH);
    // Something was just written, so what is held about it is already wrong.
    const changed = () => {
      for (const url of ["/api/home", "/api/habits", "/api/desk", "/api/budget"]) invalidate(url);
      setTimeout(load, 300);
    };
    window.addEventListener("sage:data-changed", changed);
    return () => { live = false; clearInterval(id); window.removeEventListener("sage:data-changed", changed); };
  }, [active]);

  return state;
}
