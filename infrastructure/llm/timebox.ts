/**
 * How long a model gets.
 *
 * There was no limit at all, and a provider that accepts a request and then
 * goes quiet is not an error anybody can catch: the call sat there until the
 * platform killed the function, so the `catch` that was going to show him
 * yesterday's text never ran. A call that is taking too long has to become a
 * failure while there is still time to do something about it.
 */

export interface Timebox {
  /** One try at one model. */
  attemptMs: number;
  /** Every try together. */
  totalMs: number;
}

/** Two honest attempts inside the 60 seconds a route is given. */
export const TIMEBOX: Timebox = { attemptMs: 22_000, totalMs: 44_000 };

/** Under this there is no point starting another try. */
export const MIN_ATTEMPT_MS = 2_500;

export class ModelTimeout extends Error {
  constructor(ms: number) {
    super(`The model did not answer in ${Math.max(1, Math.round(ms / 1000))}s`);
    this.name = "ModelTimeout";
  }
}

export const isTimeout = (e: unknown): boolean => e instanceof ModelTimeout;

/**
 * Run one attempt with an abort signal that fires after `ms`.
 *
 * Raced as well as aborted, because a transport that ignores its signal would
 * otherwise hang exactly as before. The timer stops the moment the call
 * settles, so a stream that has started is left alone to finish.
 */
export async function timeboxed<T>(
  call: (signal: AbortSignal) => Promise<T>,
  ms: number,
  caller?: AbortSignal,
): Promise<T> {
  const ctl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const signal = caller ? AbortSignal.any([caller, ctl.signal]) : ctl.signal;
  const running = call(signal);
  // The loser of the race still rejects once it is aborted. Nobody is left
  // listening, and that must not surface as an unhandled rejection.
  running.catch(() => {});
  try {
    return await Promise.race([
      running,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => { reject(new ModelTimeout(ms)); ctl.abort(); }, ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
