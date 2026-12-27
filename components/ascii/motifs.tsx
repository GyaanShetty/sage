"use client";

/**
 * The small animated pieces: spinners, meters, waves, rain.
 *
 * All of them take their frame from the one shared clock, so adding a
 * hundred of them to the wall costs one interval. All of them are aria-hidden
 * or labelled at the call site — a screen reader reading "⠋⠙⠹" aloud is
 * worse than silence.
 */

import { useAsciiFrame } from "@/lib/ascii-clock";

/** Braille spinner: the densest single-cell motion available in a font. */
const BRAILLE = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];

export function AsciiSpinner({ className }: { className?: string }) {
  const frame = useAsciiFrame();
  return <span className={`asc-spin${className ? ` ${className}` : ""}`} aria-hidden>{BRAILLE[frame % BRAILLE.length]}</span>;
}
