"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";
import { moodFromValue } from "@/lib/config";

interface ShellState {
  sidebarExpanded: boolean;
  coreOpen: boolean;
  wakeWord: boolean;
  ambientArmed: boolean;
  gestureNav: boolean;
  mood: "formal" | "balanced" | "playful";
  moodValue: number;
  voiceMode: "cloud" | "device";
  toggleSidebar: () => void;
  setCoreOpen: (open: boolean) => void;
  setWakeWord: (on: boolean) => void;
  setAmbientArmed: (on: boolean) => void;
  setGestureNav: (on: boolean) => void;
  setMoodValue: (v: number) => void;
  setVoiceMode: (m: "cloud" | "device") => void;
}

export const useShellStore = create<ShellState>()(
  persist(
    (set) => ({
      sidebarExpanded: false,
      coreOpen: false,
      wakeWord: false,
      ambientArmed: true,
      gestureNav: false,
      mood: "playful",
      moodValue: 80,
      voiceMode: "cloud",
      toggleSidebar: () => set((s) => ({ sidebarExpanded: !s.sidebarExpanded })),
      setCoreOpen: (coreOpen) => set({ coreOpen }),
      setWakeWord: (wakeWord) => set({ wakeWord }),
      setAmbientArmed: (ambientArmed) => set({ ambientArmed }),
      setGestureNav: (gestureNav) => set({ gestureNav }),
      setMoodValue: (moodValue) => set({ moodValue, mood: moodFromValue(moodValue) }),
      setVoiceMode: (voiceMode) => set({ voiceMode }),
    }),
    {
      name: "sage-shell",
      partialize: (s) => ({
        sidebarExpanded: s.sidebarExpanded,
        wakeWord: s.wakeWord,
        ambientArmed: s.ambientArmed,
        gestureNav: s.gestureNav,
        mood: s.mood,
        moodValue: s.moodValue,
        voiceMode: s.voiceMode,
      }),
    },
  ),
);
