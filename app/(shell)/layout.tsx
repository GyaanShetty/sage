import { NavRail } from "@/features/shell/components/nav-rail";
import { TopBar } from "@/features/shell/components/top-bar";
import { Launcher } from "@/features/shell/components/launcher";
import { Wheel } from "@/features/shell/components/wheel";
import { CommandPalette } from "@/features/command-palette/components/command-palette";
import { VoiceOverlay } from "@/features/voice/components/voice-overlay";
import { TickerTape } from "@/components/ticker-tape";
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
import { FrameRail } from "@/components/frame-rail";
import { FitPage } from "@/components/fit-page";
import { NavGuard } from "@/components/nav-guard";
import { OnlyLook } from "@/components/look";
import { FieldRail } from "@/features/shell/components/field-rail";
import { JumpKeys } from "@/features/shell/components/jump-keys";
import { FieldBar } from "@/features/shell/components/field-bar";

export default function ShellLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="shellframe">
      <OnlyLook is="terminal"><AmbientCanvas /><BootSequence /></OnlyLook>
      <BootBriefing />
      <ReminderTicker />
      <AppClock />
      <VoiceContinue />

      {/* The rail is the frame: eight destinations, always on screen.
          The function-key row it replaces is gone; the wheel and the command
          palette are still mounted and still reach the other twenty pages,
          which the rail deliberately does not list. */}
      <OnlyLook is="terminal"><NavRail /></OnlyLook>
      <OnlyLook is="field"><FieldRail /></OnlyLook>

      <div className="shellframe-col">
        <OnlyLook is="terminal"><TopBar /><TickerTape /><FrameRail edge="top" /></OnlyLook>
        <OnlyLook is="field"><FieldBar /></OnlyLook>
        <main className="hud-grid flex-1 overflow-y-auto">{children}</main>
        <OnlyLook is="terminal"><FrameRail edge="bottom" /></OnlyLook>
      </div>
      <Wheel />
      <Launcher />
      <Toaster />
      <OnlyLook is="terminal"><MotionLayer /></OnlyLook>
      <CommandPalette />
      <JumpKeys />
      <VoiceOverlay />
      <WakeWord />
      <AmbientMode />
      <AmbientVoice />
      <HudLayer />
      <FitPage />
      <GestureNav />
      <ErrorReporter />
      <NavGuard />
    </div>
  );
}
