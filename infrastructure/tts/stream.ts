import { proxyFetch } from "@/infrastructure/http/fetch";

/**
 * A provider call with two clocks: one for it to answer, one for it to go quiet.
 *
 * `AbortSignal.timeout` on the fetch covers the body as well, so a voice that
 * answered in half a second was still cut off four seconds in, with most of the
 * reply unsent. Every answer over ten seconds or so stopped mid-sentence.
 */
export async function askForAudio(url: string, init: RequestInit, answerMs: number): Promise<Response> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(new DOMException("No answer: timeout", "TimeoutError")), answerMs);
  try {
    const res = await proxyFetch(url, { ...init, signal: stop.signal });
    // A refusal is still read under the clock. Audio is not.
    if (res.ok) clearTimeout(timer);
    return res;
  } catch (e) { clearTimeout(timer); throw e; }
}

/** Longest a voice may say nothing once it has started. */
export const QUIET_MS = 10_000;

/** The same audio, given up on only if it stops arriving. */
export function steady(from: ReadableStream<Uint8Array>, quietMs = QUIET_MS): ReadableStream<Uint8Array> {
  const reader = from.getReader();
  return new ReadableStream<Uint8Array>({
    async pull(out) {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const quiet = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error(`The voice went quiet for ${quietMs}ms`)), quietMs); });
        const { done, value } = await Promise.race([reader.read(), quiet]);
        if (done) out.close(); else out.enqueue(value);
      } catch (e) { out.error(e); void reader.cancel().catch(() => {}); }
      finally { clearTimeout(timer); }
    },
    cancel(why) { return reader.cancel(why); },
  });
}
