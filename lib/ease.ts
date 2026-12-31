/**
 * Making it easier to see, read and hit.
 *
 * Kept on the device, like the look, and put on the page before it is painted
 * so nothing jumps. The words are attributes on <html>, and app/ease.css is
 * what they mean.
 */
export const SIZES = [{ id: "s", name: "Small", by: 0.92 }, { id: "m", name: "Normal", by: 1 }, { id: "l", name: "Large", by: 1.14 }, { id: "xl", name: "Largest", by: 1.3 }] as const;
export type Size = (typeof SIZES)[number]["id"];
export interface Ease { size: Size; contrast: boolean; calm: boolean; big: boolean; lines: boolean }
export const EASY: Ease = { size: "m", contrast: false, calm: false, big: false, lines: false };
export const EASE_KEY = "sage-ease", EASE_EVENT = "sage:ease";
export const EASE_FLAGS = ["contrast", "calm", "big", "lines"] as const;

export function easeFrom(raw: string | null | undefined): Ease {
  let v: Partial<Ease> | null = null;
  try { v = JSON.parse(raw ?? "null"); } catch { /* start again */ }
  if (!v || typeof v !== "object") return EASY;
  return { size: SIZES.some((s) => s.id === v.size) ? v.size! : "m", contrast: v.contrast === true, calm: v.calm === true, big: v.big === true, lines: v.lines === true };
}

export const EASE_SCRIPT = `try{var z=JSON.parse(localStorage.getItem('${EASE_KEY}')||'null'),h=document.documentElement;if(z){if(/^(s|l|xl)$/.test(z.size))h.setAttribute('data-size',z.size);${EASE_FLAGS.map((f) => `if(z.${f}===true)h.setAttribute('data-${f}','')`).join(";")}}}catch(e){}`;
export const growOf = (e: Ease): number => SIZES.find((s) => s.id === e.size)!.by;
/** Nothing should move by itself: the device asks for that, or the switch in Settings does. */
export const isCalm = (): boolean => typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true || document.documentElement.hasAttribute("data-calm"));
