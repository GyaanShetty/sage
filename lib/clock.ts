/** Minutes a zone is ahead of UTC on a given day. India is 330. */
function ahead(tz: string, at: Date): number {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(at).map((x) => [x.type, Number(x.value)]));
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

function shift(time: string, by: number): string {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  const t = (((h * 60 + m + by) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** "03:00" in UTC as the time on the wall in `tz`, and the way back. */
export const fromUtc = (time: string, tz: string, at = new Date()) => shift(time, ahead(tz, at));
export const toUtc = (time: string, tz: string, at = new Date()) => shift(time, -ahead(tz, at));
