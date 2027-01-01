/** When something was really done: what the device says, if it is in the last two months, and now if it isn't. */
export function lately(at: unknown, now = new Date()): Date {
  const t = typeof at === "string" ? Date.parse(at) : NaN;
  return Number.isFinite(t) && t < now.getTime() && now.getTime() - t < 60 * 86_400_000 ? new Date(t) : now;
}
