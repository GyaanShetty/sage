"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

interface AskState {
  open: boolean;
  /** The chat the panel is in, so it can be picked up after a reload or in Chat. */
  thread: string | null;
  /** Something picked out on a page, waiting to be asked about. */
  quote: string;
  /** To be sent as soon as the panel is up. */
  say: string;
  set: (s: Partial<Pick<AskState, "open" | "thread" | "quote" | "say">>) => void;
}

export const useAsk = create<AskState>()(
  persist((set) => ({ open: false, thread: null, quote: "", say: "", set: (s) => set(s) }), { name: "sage-ask", partialize: (s) => ({ open: s.open, thread: s.thread }) }),
);

/** Open the panel from anywhere, with something to say or something to ask about. */
export const askSage = (s: { say?: string; quote?: string } = {}) => useAsk.getState().set({ open: true, say: s.say ?? "", quote: s.quote ?? "" });
