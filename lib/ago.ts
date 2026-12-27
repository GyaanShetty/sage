/** "4m", "3h", "12d" — how long ago, as short as it can be said. */
export function agoShort(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return "never";
  const min = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (!Number.isFinite(min)) return "never";
  if (min < 1) return "now";
  if (min < 60) return `${min}m`;
  if (min < 48 * 60) return `${Math.round(min / 60)}h`;
  return `${Math.round(min / 1440)}d`;
}

/** The same inside a sentence: "4m ago", "just now", "never". */
export function agoSaid(iso: string | null | undefined, now = Date.now()): string {
  const t = agoShort(iso, now);
  return t === "now" ? "just now" : t === "never" ? t : `${t} ago`;
}

/** "every 5m", "hourly", "daily". */
export function everyShort(min: number): string {
  if (min === 1) return "every minute";
  if (min === 60) return "hourly";
  if (min >= 1200) return "daily";
  return min < 60 ? `every ${min}m` : `every ${Math.round(min / 60)}h`;
}
