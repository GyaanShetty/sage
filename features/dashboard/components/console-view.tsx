"use client";

/**
 * The console: what is standing on the left, what moved on the right, the day
 * along the bottom, and one thing large in the middle.
 *
 * It used to carry its own status strip, bezel, clock and command bar inside
 * the shell's status strip, clock and command bar. Those are gone. The bar
 * above says the time and whether anything is broken; this says what there is
 * to do about it.
 */

import dynamic from "next/dynamic";
import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { Aperture, Building2, Boxes, Images, KanbanSquare, PenLine, Tv, Vault, type LucideIcon } from "lucide-react";
import { TileGuard } from "@/components/tile-guard";
import { Hologram } from "@/features/reactor/hologram";
import { LiveTv } from "./live-tv";
import { PictureWall } from "./picture-wall";
import { BoardTile } from "./board-tile";
import { HeroCanvas } from "./hero-canvas";
import { Docket } from "./docket";
import { DirectivesPanel } from "./routine-tiles";
import { AgendaPanel } from "./agenda-panel";
import { GmailPanel } from "./gmail-panel";
import { MarketsList } from "./markets-list";
import { HotTopics } from "./hot-topics";
import { MorningWire } from "./morning-wire";
import { SitrepBand } from "./sitrep-band";
import { TaskBoard } from "./task-board";
import { ProgressPanel } from "./progress-panel";
import { TrainingTile } from "./training-tile";
import { MiniCalendar } from "./mini-calendar";
import { BriefTile } from "./brief-tile";
import { MorningTile } from "./morning-tile";
import { ActivityTile } from "./activity-tile";
import type { EventRow, TaskRow } from "./command-view";
import { HabitsPane, NsePane } from "./nse-habits";
import { ProductsPane, SchoolPane, VaultPane } from "./register-panes";
import { sound } from "@/lib/sound";
import "../console.css";

const wait = () => <div className="tile-wait">One moment</div>;
const MarketStage = dynamic(() => import("./stages").then((m) => m.MarketStage), { ssr: false, loading: wait });
const VaultStage = dynamic(() => import("./stages").then((m) => m.VaultStage), { ssr: false, loading: wait });
const ProductStage = dynamic(() => import("./stages").then((m) => m.ProductStage), { ssr: false, loading: wait });

type Stage = "market" | "vault" | "product" | "core" | "tasks" | "wire" | "board" | "live";

const STAGES: { id: Stage; label: string; icon: LucideIcon }[] = [
  { id: "core", label: "Core", icon: Aperture },
  { id: "market", label: "Market", icon: Building2 },
  { id: "vault", label: "Vault", icon: Vault },
  { id: "product", label: "Products", icon: Boxes },
  { id: "tasks", label: "Tasks", icon: KanbanSquare },
  { id: "wire", label: "Wire", icon: Images },
  { id: "board", label: "Canvas", icon: PenLine },
  { id: "live", label: "TV", icon: Tv },
];
const isStage = (v: string | null): v is Stage => STAGES.some((s) => s.id === v);

export function ConsoleView({ tasks, setTasks, events, onWall }: {
  tasks: TaskRow[]; setTasks: Dispatch<SetStateAction<TaskRow[]>>; events: EventRow[] | null; onWall: () => void;
}) {
  // Remembered: what deserves half the screen is different at 7am and 7pm.
  const [stage, setStage] = useState<Stage>("core");
  useEffect(() => {
    try { const v = localStorage.getItem("sage-stage"); if (isStage(v)) setStage(v); } catch { /* the default stands */ }
  }, []);
  const pick = (v: Stage) => {
    setStage(v); sound.detent();
    try { localStorage.setItem("sage-stage", v); } catch { /* not worth failing over */ }
  };

  return (
    <div className="console">
      <section className="cns-fr cns-left" aria-label="Standing">
        <div className="cns-rail">
          <TileGuard name="SITREP"><SitrepBand /></TileGuard>
          <TileGuard name="AGENDA"><AgendaPanel events={events} /></TileGuard>
          <TileGuard name="DIRECTIVES"><DirectivesPanel tasks={tasks} setTasks={setTasks} /></TileGuard>
          <TileGuard name="HABITS"><HabitsPane /></TileGuard>
          <TileGuard name="PRODUCTS"><ProductsPane /></TileGuard>
          <TileGuard name="CALENDAR"><MiniCalendar events={events} /></TileGuard>
          <TileGuard name="TRAINING"><TrainingTile events={events} /></TileGuard>
          <TileGuard name="INBOX"><GmailPanel /></TileGuard>
        </div>
      </section>

      <section className="cns-stage" data-stage={stage} aria-label="Stage">
        <div className="cns-tabs">
          {STAGES.map((s) => (
            <button key={s.id} data-stage={s.id} aria-pressed={stage === s.id} onClick={() => pick(s.id)}>
              <s.icon size={13} strokeWidth={1.75} aria-hidden />{s.label}
            </button>
          ))}
          <button className="cns-wall" onClick={onWall}>Wall</button>
        </div>
        <div className="cns-stage-media" key={stage}>
          <TileGuard name="STAGE">
            {stage === "core" && <Hologram tasks={tasks} events={events} />}
            {stage === "market" && <MarketStage />}
            {stage === "vault" && <VaultStage />}
            {stage === "product" && <ProductStage />}
            {stage === "live" && <LiveTv />}
            {stage === "tasks" && <TaskBoard />}
            {stage === "wire" && <PictureWall />}
            {stage === "board" && <BoardTile />}
          </TileGuard>
        </div>
      </section>

      <section className="cns-fr cns-right" aria-label="Moving">
        <div className="cns-rail">
          {/* The docket leads: it is the only panel here asking for an answer. */}
          <TileGuard name="DOCKET"><Docket /></TileGuard>
          <TileGuard name="MARKETS"><MarketsList limit={8} /></TileGuard>
          <TileGuard name="NSE"><NsePane /></TileGuard>
          <TileGuard name="VAULT"><VaultPane /></TileGuard>
          <TileGuard name="SCHOOL"><SchoolPane /></TileGuard>
          <TileGuard name="BRIEF"><BriefTile /></TileGuard>
          <TileGuard name="PROGRESS"><ProgressPanel /></TileGuard>
          <TileGuard name="MORNING"><MorningTile /></TileGuard>
          <TileGuard name="ACTIVITY"><ActivityTile /></TileGuard>
          <TileGuard name="HOTTOPICS"><HotTopics /></TileGuard>
          <TileGuard name="MORNINGWIRE"><MorningWire /></TileGuard>
        </div>
      </section>

      <section className="cns-foot" aria-label="Today, hour by hour">
        <TileGuard bare name="TIMELINE"><HeroCanvas events={events} /></TileGuard>
      </section>
    </div>
  );
}
