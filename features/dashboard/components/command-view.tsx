"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import "@/components/page.css";
import { Hologram } from "@/features/reactor/hologram";
import { HeroCanvas } from "./hero-canvas";
import { HabitsPane, NsePane } from "./nse-habits";
import { ProductsPane, SchoolPane, VaultPane } from "./register-panes";
import "../command.css";
import "../wall.css";
import { ExpandModal } from "@/components/expand-modal";
import { TaskManager } from "./task-manager";
import { AtlasMap } from "@/features/atlas/atlas-map";
import { TileGuard } from "@/components/tile-guard";
import { MarketsList } from "./markets-list";
import { Pane } from "@/components/pane";

import { MorningWire } from "./morning-wire";
import { BoardPanel } from "./board-panel";
import { LiveTv } from "./live-tv";
import { GmailPanel } from "./gmail-panel";
import { AgendaPanel } from "./agenda-panel";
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
import { BriefTile } from "./brief-tile";
import { useTasks } from "../use-tasks";

/* ─── data contracts (all real, server-fetched) ─── */

export interface TaskRow { id: string; title: string; status: string; dueAt: string | null }
export interface EventRow { id?: string; summary: string; start: string; allDay?: boolean }

/* ─── main view ─── */
export function CommandView({
  tasks: initialTasks,
  events,
}: {
  tasks: TaskRow[];
  events: EventRow[] | null;
}) {
  const [tasks, setTasks] = useTasks(initialTasks);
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

  const [taskModal, setTaskModal] = useState(false);

  if (view === "console") {
    return (
      <ConsoleView
        tasks={tasks}
        setTasks={setTasks}
        events={events}
        onWall={() => pick("wall")}
      />
    );
  }

  return (
    <div className="wall-shell">
      {/* On the body, because the page transition leaves a filter on its
          wrapper and `fixed` inside a filter is fixed to something that
          scrolls. */}
      {createPortal(<button className="wall-back" onClick={() => pick("console")}>Back to console</button>, document.body)}

      {/* Everything at once, for reading rather than working. Each band sums to
          twelve on one shared height, which is the one rule this grid cannot
          bend. Anything with a page or a place in the Core of its own is not
          repeated here. */}
      <div className="wall">
        <div className="wall-pack">
          <div className="t-12x5"><TileGuard name="STAGE"><div className="wall-cell wall-holo"><Hologram tasks={tasks} events={events} /></div></TileGuard></div>
          <div className="t-12x2"><TileGuard name="TIMELINE"><div className="wall-cell wall-day"><HeroCanvas events={events} /></div></TileGuard></div>

          <div className="t-6x3"><TileGuard name="DOCKET"><Docket /></TileGuard></div>
          <div className="t-6x3"><TileGuard name="SITREP"><SitrepBand /></TileGuard></div>

          <div className="t-12x5"><TileGuard name="LIVETV"><LiveTv /></TileGuard></div>

          <div className="t-3x5"><TileGuard name="DIRECTIVES">
            <DirectivesPanel tasks={tasks} setTasks={setTasks} onManage={() => setTaskModal(true)} />
          </TileGuard></div>
          <div className="t-3x5"><TileGuard name="AGENDA"><AgendaPanel events={events} /></TileGuard></div>
          <div className="t-3x5"><TileGuard name="INBOX"><GmailPanel /></TileGuard></div>
          <div className="t-3x5"><TileGuard name="MORNINGWIRE"><MorningWire /></TileGuard></div>

          <div className="t-12x6"><TileGuard name="PICTURES"><PictureWall /></TileGuard></div>

          <Pane title="Map" className="wall-map t-4x4" noZoom>
            <AtlasMap lat={12.9352} lon={77.6245} />
          </Pane>
          <div className="t-4x4"><TileGuard name="CHARTS"><ChartsPanel /></TileGuard></div>
          <div className="t-4x4"><TileGuard name="HOTTOPICS"><HotTopics /></TileGuard></div>

          <div className="t-3x4"><TileGuard name="MARKETS"><MarketsList limit={12} /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="BOARD"><BoardPanel /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="LEETCODE"><CodeTile /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="STUDY"><StudyTile /></TileGuard></div>

          <div className="t-12x4"><TileGuard name="NSE"><NsePane wide /></TileGuard></div>
          <div className="t-4x3"><TileGuard name="VAULT"><VaultPane wide /></TileGuard></div>
          <div className="t-4x3"><TileGuard name="PRODUCTS"><ProductsPane wide /></TileGuard></div>
          <div className="t-4x3"><TileGuard name="SCHOOL"><SchoolPane /></TileGuard></div>
          <div className="t-12x2"><TileGuard name="HABITS"><HabitsPane wide /></TileGuard></div>

          <div className="t-3x4"><TileGuard name="BUDGET"><BudgetTile /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="SPEND"><SpendTile /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="EXPENSES"><ExpenseTile /></TileGuard></div>
          <div className="t-3x4"><TileGuard name="REVIEW"><ReviewTile /></TileGuard></div>

          {/* The canvas mounts when the tile comes near the viewport. */}
          <div className="t-12x8"><TileGuard name="WHITEBOARD"><BoardTile /></TileGuard></div>

          <div className="t-6x3"><TileGuard name="BRIEF"><BriefTile /></TileGuard></div>
          <div className="t-6x3"><TileGuard name="DEBRIEF"><BriefBlock /></TileGuard></div>
        </div>

        <ExpandModal open={taskModal} onClose={() => setTaskModal(false)} title="Directives" tag="Add, edit, remove">
          <TaskManager tasks={tasks} setTasks={setTasks} />
        </ExpandModal>
      </div>
    </div>
  );
}
