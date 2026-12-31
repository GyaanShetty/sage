"use client";

import { useEffect } from "react";
import { MotionConfig } from "framer-motion";
import { AmbientMode } from "@/components/ambient-mode";
import { AmbientVoice } from "@/components/ambient-voice";
import { BootBriefing } from "@/components/boot-briefing";
import { HudLayer } from "@/components/hud-layer";
import { TargetLock } from "@/components/target-lock";
import { Toaster } from "@/components/toaster";
import { VoiceContinue } from "@/components/voice-continue";
import { PickText } from "@/features/ask/pick-text";
import { GestureNav } from "@/features/gestures/gesture-nav";
import { VoiceOverlay } from "@/features/voice/components/voice-overlay";
import { WakeWord } from "@/features/voice/wake-word";
import { WriteHelp } from "@/features/write/write-help";

export default function LaterAll({ missed }: { missed: { type: string; detail: unknown }[] }) {
  // Asked for before any of this was here. Said again, now that somebody is listening.
  useEffect(() => { for (const m of missed.splice(0)) window.dispatchEvent(new CustomEvent(m.type, { detail: m.detail })); }, [missed]);
  return (
    <MotionConfig reducedMotion="user">
      <BootBriefing /><VoiceContinue /><TargetLock /><Toaster /><PickText /><WriteHelp />
      <VoiceOverlay /><WakeWord /><AmbientMode /><AmbientVoice /><HudLayer /><GestureNav />
    </MotionConfig>
  );
}
