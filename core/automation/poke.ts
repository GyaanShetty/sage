import { after } from "next/server";
import type { EventKind } from "./recipe";

const asked = new Map<EventKind, number>();
/**
 * Something was just written down that an automation may be waiting for.
 *
 * Looked at once the answer has gone back, so the tap that did it isn't kept
 * waiting. Outside a request there is no "after", and the clock finds it
 * within a few minutes anyway. Fifty tasks finished in one sync ask once.
 */
export function poke(on: EventKind): void {
  if (Date.now() - (asked.get(on) ?? 0) < 1500) return;
  try {
    after(async () => {
      asked.delete(on);
      const { runHappenings } = await import("./run");
      await runHappenings(undefined, on).catch((e: Error) => console.error("[automation]", e.message));
    });
    asked.set(on, Date.now());
  } catch { /* nobody is waiting on an answer here */ }
}
