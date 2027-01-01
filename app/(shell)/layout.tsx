import { Suspense } from "react";
import { AmbientCanvas, BootSequence, InstrumentBar, MotionLayer, NavRail } from "@/features/shell/components/terminal-shell";
import { CoreHost } from "@/features/reactor/core-host";
import { ErrorReporter } from "@/components/error-reporter";
import { ReminderTicker } from "@/components/reminder-ticker";
import { AppClock } from "@/components/app-clock";
import { NavGuard } from "@/components/nav-guard";
import { OnlyLook } from "@/components/look";
import { FieldRail } from "@/features/shell/components/field-rail";
import { FocusHost } from "@/features/focus/focus-bits";
import { SoundHost } from "@/features/sound/host";
import { JumpKeys } from "@/features/shell/components/jump-keys";
import { FieldBar } from "@/features/shell/components/field-bar";
import { AskHost } from "@/features/ask/host";
import { AddHost } from "@/features/add/host";
import { OfflinePill } from "@/components/offline-pill";
import { LecturePill } from "@/features/lecture/pill";
import { Fast } from "@/components/fast";
import { Later } from "@/components/later";
import "@/features/ask/ask.css";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shellframe">
      <a className="skip" href="#page">Go to the page</a>
      <OnlyLook is="terminal"><AmbientCanvas /><BootSequence /></OnlyLook>
      <ReminderTicker />
      <AppClock />
      <FocusHost />
      <SoundHost />

      {/* The rail is the places opened every day. The Core is everything. */}
      <OnlyLook is="terminal"><NavRail /></OnlyLook>
      <OnlyLook is="field"><FieldRail /></OnlyLook>

      <div className="shellframe-col">
        <OnlyLook is="terminal"><InstrumentBar /></OnlyLook>
        <OnlyLook is="field"><FieldBar /></OnlyLook>
        <div className="shellframe-body">
          {/* A page's code can land after the shell's. Without a boundary of its own
              React loses its place in here while taking the page over, and draws
              everything again: about one cold load in fifty. */}
          <main id="page" className="hud-grid flex-1 overflow-y-auto"><Suspense>{children}</Suspense></main>
          <AskHost />
        </div>
      </div>
      <CoreHost />
      <OnlyLook is="terminal"><MotionLayer /></OnlyLook>
      <JumpKeys />
      <AddHost />
      <LecturePill />
      <OfflinePill />
      <Later />
      <Fast />
      <ErrorReporter />
      <NavGuard />
    </div>
  );
}
