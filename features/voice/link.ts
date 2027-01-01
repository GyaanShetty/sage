/**
 * What to do when the live line drops.
 *
 * It always drops in the end: the service closes every connection after a
 * while, a phone changes network, a model is retired. None of that is the end
 * of the conversation, so the line is picked up again with the handle the
 * service gave out, which keeps what was said.
 */
export interface Link { model: number; handle: string | null; /** Drops in a row, none of them after a steady spell. */ quick: number }
export interface Ended { /** It got as far as talking. */ ready: boolean; /** How long it was up, ms. */ aged: number; /** The network failed, not the service. */ net?: boolean }

/** Up this long and the line counts as good again. */
export const STEADY_MS = 20_000;
const TRIES = 6;

/** The next line to try and how long to wait first. Null to give up. */
export function nextLink(was: Link, ended: Ended, models: number): (Link & { wait: number }) | null {
  if (ended.ready && ended.aged >= STEADY_MS) return { ...was, quick: 0, wait: 0 };
  const quick = was.quick + 1, wait = Math.min(4000, 150 * 2 ** quick);
  if (quick > TRIES) return null;
  if (ended.net) return { ...was, quick, wait };
  const other = was.model + 1 < models ? { model: was.model + 1, handle: null, quick: 0, wait } : null;
  // Refused outright: the handle may be stale, and after that it is the model.
  if (!ended.ready) return was.handle ? { ...was, handle: null, quick, wait } : other;
  if (quick >= 3 && other) return other;
  return { ...was, handle: quick >= 2 ? null : was.handle, quick, wait };
}
