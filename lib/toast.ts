/** A line in the corner that goes away by itself. */
export function toast(title: string, body?: string): void {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("sage:toast", { detail: { title, body } }));
}
