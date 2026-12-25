"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { DashHero } from "@/features/dashboard/components/dash-hero";
import { HabitsPane, NsePane } from "./nse-habits";
import "../command.css";
import "../wall.css";
import { ExpandModal } from "@/components/expand-modal";
import { TaskManager } from "./task-manager";
import { AtlasMap } from "@/features/atlas/atlas-map";
import { TileGuard } from "@/components/tile-guard";
import {
  KeyMetricsTile, } from "./wall-tiles";
import { MarketsList } from "./markets-list";
import { QuickLaunch } from "./quick-launch";
import { Pane } from "@/components/pane";

import { MorningWire } from "./morning-wire";
import { BoardPanel } from "./board-panel";
import { LiveTv } from "./live-tv";
import { GmailPanel } from "./gmail-panel";
import { AgendaPanel } from "./agenda-panel";
import { MorningBlock } from "@/features/morning/morning-block";
import { ChartsPanel } from "./charts-panel";
import { SitrepBand } from "./sitrep-band";
import { HotTopics } from "./hot-topics";
import { ExpenseTile, DirectivesPanel } from "./routine-tiles";
import { BoardTile } from "./board-tile";
import { PictureWall } from "./picture-wall";
import { Docket } from "./docket";
import { ConsoleView } from "./console-view";
import { CodeTile, SpendTile, ReviewTile } from "./wall-tiles";
import { BudgetTile } from "./ops-tiles";
import { StudyTile } from "./chart-tiles";
import { BriefBlock } from "./brief-block";
import { TZ } from "@/lib/config";

/* ─── data contracts (all real, server-fetched) ─── */



export interface TaskRow { id: string; title: string; status: string; dueAt: string | null }
export interface EventRow { id?: string; summary: string; start: string; allDay?: boolean }
export interface NoteRow { id: string; title: string; createdAt: string }
export interface LogRow { type: string; createdAt: string }
export interface Stats { memories: number; sources: number; runs: number; notes: number }
export interface WeatherRow { temp: number; high: number; low: number; label: string; wind: number; place: string; aqi?: number | null }


/* ─── main view ─── */
export function CommandView({
  tasks: initialTasks,
  events,
  log,
  weather,
}: {
  tasks: TaskRow[];
  events: EventRow[] | null;
  log: LogRow[];
  stats: Stats;
  weather: WeatherRow | null;
}) {
  const [tasks, setTasks] = useState(initialTasks);
  /*
   * Console by default, wall one click away.
   *
   * The console is the view he asked for and the right one for actually
   * working; the wall is still the right view for reading everything at
   * once on a Sunday. Kept in localStorage so the choice survives a reload
   * — a view toggle that resets on every visit is not a choice, it is a
   * setting he has to make again every morning.
   */
  const [view, setView] = useState<"console" | "wall">("console");
  useEffect(() => {
    try {
      if (localStorage.getItem("sage-view") === "wall") setView("wall");
    } catch {
      /* private window, blocked storage — the default is fine. */
    }
  }, []);
  const pick = (v: "console" | "wall") => {
    setView(v);
    try { localStorage.setItem("sage-view", v); } catch { /* not worth failing over */ }
  };

  const [focusSec, setFocusSec] = useState(25 * 60);
  const [focusRun] = useState(false);
  const [taskModal, setTaskModal] = useState(false);


  const now = new Date();
  const open = tasks.filter((t) => t.status !== "done").length;
  // Overdue rather than a generic "alerts" count: a number on the hero has to
  // mean something you can act on, and this one names the thing that is late.
  const overdue = tasks.filter((t) => t.status !== "done" && t.dueAt && Date.parse(t.dueAt) < Date.now()).length;
  const todays = (events ?? []).filter((e) => new Date(e.start).toDateString() === now.toDateString());


  /* focus timer */
  useEffect(() => {
    if (!focusRun) return;
    const t = setInterval(() => setFocusSec((s) => (s > 0 ? s - 1 : 25 * 60)), 1000);
    return () => clearInterval(t);
  }, [focusRun]);


  /* Week / day-of-year / quarter, in IST.
     Deriving these from toISOString would put late-evening glances on
     tomorrow's numbers at +05:30 — a clock that is wrong every evening. */
  const dayKeyIst = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now);
  const istYear = Number(dayKeyIst.slice(0, 4));
  const doy = Math.floor((Date.parse(`${dayKeyIst}T00:00:00Z`) - Date.UTC(istYear, 0, 1)) / 86400000) + 1;
  const week = Math.ceil(doy / 7);
  const quarter = Math.floor(Number(dayKeyIst.slice(5, 7)) / 3.01) + 1;
  const focusMin = Math.round((25 * 60 - focusSec) / 60);
  const agentRunning = log.some((l) => l.type.startsWith("agent."));

  if (view === "console") {
    return (
      <ConsoleView
        tasks={tasks}
        events={events}
        weather={weather ? `${Math.round(weather.temp)}°` : null}
        onWall={() => pick("wall")}
      />
    );
  }

  return (
    <div className="wall-shell">
      {/* The way back. Without it the wall is a one-way door, which is
          how a view toggle becomes a trap. On the body, because the page
          transition leaves a filter on its wrapper and `fixed` inside a
          filter is fixed to something that scrolls. The wall is only ever
          chosen after mount, so there is always a body. */}
      {createPortal(<button className="wall-back" onClick={() => pick("console")}>← Console</button>, document.body)}
      {/*
        Pages, not one wall.
        Twenty-nine panes on one screen was dense in panes and sparse in
        content — thirty small boxes each holding one number, which is what
        "empty" turned out to mean. Ten or so per page makes each one twice
        the size, which is the room a chart needs to be worth drawing.
        Client state rather than routes: the data is already loaded, so
        switching should cost nothing.
      */}

    <div className="wall">
      {/* ── ROW 1 ─────────────────────────────────────────────────────────
          The map leads, at the width it earns. */}
      {/*
        Each tile declares how much room it needs; the grid fits the rest
        around it. `t-lg` is a chart with an axis, `t-md` a list, `t-sm` a
        figure — and dense packing backfills whatever a large tile leaves
        behind, so there is no hole to stare at.
      */}
      {/*
        Terminal density, at a size that can still be read.
        Twenty-nine panes was unreadable and six was empty; this is sixteen to
        eighteen a page, mostly quarter-width, which at 1600px is about
        385x200 each — enough for a title, a figure and four rows, which is
        what these panes actually contain.
      */}
        <div className="wall-pack has-hero">
          {/* The band the eye lands on before it starts reading numbers. It
              pays for its height by taking eight tiles off this wall — the
              biometrics, sky, clocks, spend, focus and task-rhythm readouts
              all already exist on Body, Work and Markets, and having them
              here as well is what made the overview a wall of everything
              rather than an overview of anything. */}
          <div className="t-12x3">
            <DashHero
              open={open}
              events={todays.length}
              eventRows={events}
              overdue={overdue}
              agentRunning={agentRunning}
              weather={weather ? `${Math.round(weather.temp)}°` : null}
            />
          </div>

          {/*
           * The big panel at the top, with the auxiliaries beside it.
           *
           * The map is the one panel that is worth being large — it is the
           * only thing on the wall you read by looking rather than by
           * reading. Sitrep flanks it on the left because it is the sentence
           * that says what today is; markets on the right because it is the
           * column you scan. Both are tall and narrow, which is the shape
           * that suits a paragraph and a list and does not suit a map.
           */}
          {/*
           * The wall, in the order of his day.
           *
           * He wrote the routine out: mail, then the wire, then LeetCode,
           * then markets, then the schedule, then the plan — college — then
           * study, money and the board in the evening, with video running
           * throughout. The wall now follows that order top to bottom, and
           * every one of the fourteen things on his list has a pane. Six of
           * them already existed as tiles elsewhere in the tree and were
           * simply never placed here: LeetCode, study, budget, spend,
           * review. Two did not exist at all and are new.
           *
           * Television stays at the top because it is the one thing on the
           * wall that is *happening*; everything else is a reading of
           * something that already happened.
           *
           * Bands: 3 + 5 + 5 + 6 + 4 + 4 + 4 + 3 + 2 = 36 rows. The wall
           * scrolls, and every band sums to 12 columns on a shared row span,
           * which is the one rule this grid cannot bend — a tile with no span
           * class takes the implicit minimum and renders as a sliver.
           */}
          {/*
           * v2 sits at the top, above the television.
           *
           * Everything below this line answers a question; this is the only
           * pane that proposes work and then does it, and a thing that waits
           * for a decision has to be where decisions get made. Below the
           * fold it would be a notifications screen nobody opens.
           */}
          <div className="t-12x4"><TileGuard name="DOCKET"><Docket n={0} /></TileGuard></div>

          <div className="t-12x5"><TileGuard name="LIVETV"><LiveTv n={1} /></TileGuard></div>

          {/* 1 · 3 · 6 · 7 — the mail, the wire, the day, the list.
              Outlook was here and is gone: the Azure app is single-tenant, so
              that pane could only ever say "not connected" and fail a request
              every five minutes. Directives took the slot — a tall narrow
              column beside mail and calendar is the shape of a list, and the
              list that belongs in the morning is what he has to do. */}
          <div className="t-3x5"><TileGuard name="INBOX"><GmailPanel n={2} /></TileGuard></div>
          <div className="t-3x5"><TileGuard name="DIRECTIVES">
            <DirectivesPanel n={3} tasks={tasks} setTasks={setTasks} onManage={() => setTaskModal(true)} />
          </TileGuard></div>
          <div className="t-3x5"><TileGuard name="MORNINGWIRE"><MorningWire n={4} /></TileGuard></div>
          <div className="t-3x5"><TileGuard name="AGENDA"><AgendaPanel n={5} events={events} /></TileGuard></div>

          {/* 7 — plan the day. */}
          {/* The wire, in pictures. Every story already arrived with a
              photograph and the wall showed one of them, at 78px. */}
          <div className="t-12x6"><TileGuard name="PICTURES"><PictureWall n={20} /></TileGuard></div>

          <div className="t-12x6"><TileGuard name="MORNINGBLOCK"><div className="wall-cell mb-cell"><MorningBlock /></div></TileGuard></div>

          <Pane n={6} title="Atlas Map" status="ONLINE · © OSM" live className="wall-map t-4x5" frame noZoom>
            <AtlasMap lat={12.9352} lon={77.6245} compact />
          </Pane>
          <div className="t-4x5"><TileGuard name="CHARTS"><ChartsPanel n={7} /></TileGuard></div>
          {/* Hot topics earns its place by breadth: a term only shows once two
              separate publishers are running it, so this is what the desk is
              actually chasing rather than what one outlet happens to repeat. */}
          <div className="t-4x5"><TileGuard name="HOTTOPICS"><HotTopics n={8} /></TileGuard></div>

          {/* 5 · 4 — skim the markets, then the day's problem. */}
          <div className="t-3x4"><TileGuard name="MARKETS"><MarketsList n={9} limit={12} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="BOARD"><BoardPanel n={10} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="LEETCODE"><CodeTile n={11} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="STUDY"><StudyTile n={12} /></TileGuard></div>

          {/* The whole exchange, read once after the close. */}
          <div className="t-12x4"><TileGuard name="NSE"><NsePane n={21} wide /></TileGuard></div>
          <div className="t-12x2"><TileGuard name="HABITS"><HabitsPane n={22} wide /></TileGuard></div>

          {/* 11 · 12 — the evening: the budget, what went out, logging what
              just went out. Subscriptions had the third slot and lost it: it
              could only ever show what the receipt scanner had already
              found, so it was an empty box, and the thing he does several
              times a day is record a spend. */}
          <div className="t-3x4"><TileGuard name="BUDGET"><BudgetTile n={13} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="SPEND"><SpendTile n={14} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="EXPENSES"><ExpenseTile n={15} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="REVIEW"><ReviewTile n={16} /></TileGuard></div>

          {/*
           * 13 — the whiteboard, with room to work.
           *
           * It was a quarter tile listing board names, which told him his
           * boards existed and sent him elsewhere to use one. He calls it his
           * main workspace, so it gets the full width and eight rows — about
           * 740px, taller than anything else on the wall including the
           * television. The canvas mounts when the tile comes near the
           * viewport rather than on first paint.
           */}
          <div className="t-12x8"><TileGuard name="WHITEBOARD"><BoardTile n={17} /></TileGuard></div>

          <div className="t-4x3"><TileGuard name="SITREP"><div className="wall-cell"><SitrepBand compact /></div></TileGuard></div>
          <div className="t-4x3"><TileGuard name="KEYMETRICS">
            <KeyMetricsTile n={18} week={week} doy={doy} quarter={quarter} open={open} focusMin={focusMin} />
          </TileGuard></div>
          <div className="t-4x3"><TileGuard name="LAUNCH"><QuickLaunch n={19} /></TileGuard></div>

          <div className="t-12x2"><TileGuard name="DEBRIEF"><div className="wall-cell"><BriefBlock /></div></TileGuard></div>
        </div>

      <ExpandModal open={taskModal} onClose={() => setTaskModal(false)} title="Directives" tag="ADD · EDIT · REMOVE">
        <TaskManager tasks={tasks} setTasks={setTasks} />
      </ExpandModal>
    </div>
    </div>
  );
}
