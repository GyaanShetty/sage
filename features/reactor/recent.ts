/** The last few pages he was on, for a way back that is not the back button. */
const KEY = "sage-recent";

export function recentPages(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch { return []; }
}

export function visited(href: string): void {
  try { localStorage.setItem(KEY, JSON.stringify([href, ...recentPages().filter((h) => h !== href)].slice(0, 8))); } catch { /* not worth failing over */ }
}
