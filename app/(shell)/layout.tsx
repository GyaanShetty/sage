import { NavRail } from "@/features/shell/components/nav-rail";
import { InstrumentBar } from "@/features/shell/components/instrument-bar";
import { CoreHost } from "@/features/reactor/core-host";
import { TargetLock } from "@/components/target-lock";
import { VoiceOverlay } from "@/features/voice/components/voice-overlay";
import { Toaster } from "@/components/toaster";
import { MotionLayer } from "@/components/motion-layer";
import { AmbientCanvas } from "@/components/ambient-canvas";
import { AmbientMode } from "@/components/ambient-mode";
import { AmbientVoice } from "@/components/ambient-voice";
import { BootSequence } from "@/components/boot-sequence";
import { BootBriefing } from "@/components/boot-briefing";
import { WakeWord } from "@/features/voice/wake-word";
import { HudLayer } from "@/components/hud-layer";
import { GestureNav } from "@/features/gestures/gesture-nav";
import { ErrorReporter } from "@/components/error-reporter";
import { ReminderTicker } from "@/components/reminder-ticker";
import { AppClock } from "@/components/app-clock";
import { VoiceContinue } from "@/components/voice-continue";
import { NavGuard } from "@/components/nav-guard";
import { OnlyLook } from "@/components/look";
import { FieldRail } from "@/features/shell/components/field-rail";
import { FocusHost } from "@/features/focus/focus-bits";
import { JumpKeys } from "@/features/shell/components/jump-keys";
import { FieldBar } from "@/features/shell/components/field-bar";
import { AskHost } from "@/features/ask/panel";
import { PickText } from "@/features/ask/pick-text";
import "@/features/ask/ask.css";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shellframe">
      <OnlyLook is="terminal"><AmbientCanvas /><BootSequence /></OnlyLook>
      <BootBriefing />
      <ReminderTicker />
      <AppClock />
      <FocusHost />
      <VoiceContinue />

      {/* The rail is the places opened every day. The Core is everything. */}
      <OnlyLook is="terminal"><NavRail /></OnlyLook>
      <OnlyLook is="field"><FieldRail /></OnlyLook>

      <div className="shellframe-col">
        <OnlyLook is="terminal"><InstrumentBar /></OnlyLook>
        <OnlyLook is="field"><FieldBar /></OnlyLook>
        <div className="shellframe-body">
          <main className="hud-grid flex-1 overflow-y-auto">{children}</main>
          <AskHost />
        </div>
      </div>
      <CoreHost />
      <TargetLock />
      <Toaster />
      <OnlyLook is="terminal"><MotionLayer /></OnlyLook>
      <PickText />
      <JumpKeys />
      <VoiceOverlay />
      <WakeWord />
      <AmbientMode />
      <AmbientVoice />
      <HudLayer />
      <GestureNav />
      <ErrorReporter />
      <NavGuard />
    </div>
  );
}
