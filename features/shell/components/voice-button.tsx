"use client";

import { useEffect, useState } from "react";
import { Mic } from "lucide-react";

/** What voice is doing, so the button says it as well as starting it. */
export function VoiceButton({ className = "ib-b" }: { className?: string }) {
  const [state, setState] = useState("off");
  useEffect(() => {
    const on = (e: Event) => setState(String((e as CustomEvent).detail));
    window.addEventListener("sage:voice-state", on);
    return () => window.removeEventListener("sage:voice-state", on);
  }, []);
  return (
    <button className={className} data-voice={state} disabled={state !== "off"} onClick={() => window.dispatchEvent(new CustomEvent("sage:engage-voice"))} aria-label="Talk to SAGE" title="Talk to SAGE">
      <Mic size={16} strokeWidth={1.75} aria-hidden />
    </button>
  );
}
