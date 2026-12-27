"use client";

import { useCallback, useEffect, useRef } from "react";
import { useCanvas } from "@/lib/use-canvas";
import { arcColour, SUIT_EVENT } from "@/lib/suit";
import { reactor } from "@/features/reactor/draw";

/** How lit it is while voice is doing each thing. */
const VOICE: Record<string, number> = { off: 0, idle: 0.1, listening: 0.45, thinking: 0.75, connecting: 0.75, speaking: 1 };

/**
 * How lit SAGE is right now, eased, for anything drawn on a canvas. Call `step`
 * once a frame. `kick` changes to give it one pulse.
 */
export function useEnergy(level = 0, kick?: unknown) {
  const light = useRef({ rgb: "127 220 255", now: 0, want: level, voice: 0 });

  useEffect(() => {
    const l = light.current;
    const colour = () => { l.rgb = arcColour(); };
    const onVoice = (e: Event) => { l.voice = VOICE[String((e as CustomEvent).detail)] ?? 0; };
    colour();
    window.addEventListener(SUIT_EVENT, colour);
    window.addEventListener("sage:voice-state", onVoice);
    return () => { window.removeEventListener(SUIT_EVENT, colour); window.removeEventListener("sage:voice-state", onVoice); };
  }, []);
  useEffect(() => { light.current.want = level; }, [level]);
  useEffect(() => { light.current.now = Math.min(1, light.current.now + 0.55); }, [kick]);

  return useCallback((dt: number) => {
    const l = light.current;
    l.now += (Math.max(l.want, l.voice) - l.now) * Math.min(1, dt * 3.4);
    return l;
  }, []);
}

/**
 * The mark, alive.
 *
 * It is the same object in the bar, in the Core and on the way in, and it is
 * lit by what SAGE is doing: quiet at rest, brighter while it listens, full
 * while it talks.
 */
export function Reactor({ className, level = 0, kick, build = 0 }: {
  className?: string; level?: number; kick?: unknown;
  /** Seconds to put itself together when it first appears. */
  build?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const step = useEnergy(level, kick);

  useCanvas(ref, ({ ctx, w, h, t, dt }) => {
    const { now, rgb } = step(dt);
    reactor(ctx, w / 2, h / 2, Math.min(w, h) / 2, t, now, rgb, build ? Math.min(1, t / build) : 1);
  }, { redraw: level });

  return <canvas ref={ref} className={className} aria-hidden />;
}
