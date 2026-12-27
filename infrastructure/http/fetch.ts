import { fetch as undiciFetch, EnvHttpProxyAgent } from "undici";

const agent = process.env.HTTPS_PROXY || process.env.https_proxy ? new EnvHttpProxyAgent() : null;

const direct: typeof globalThis.fetch = agent
  ? ((((url: Parameters<typeof undiciFetch>[0], init?: Parameters<typeof undiciFetch>[1]) =>
      undiciFetch(url, { ...init, dispatcher: agent })) as unknown) as typeof globalThis.fetch)
  : globalThis.fetch;

/** Nothing the app asks for should take longer than this. */
const PATIENCE_MS = 25_000;

/**
 * Fetch for anything outside. Goes through the proxy when there is one, and
 * always has a time limit: most of the callers never set one, so a mailbox or a
 * calendar that stopped answering held its page until the platform cut it off.
 */
export const proxyFetch: typeof globalThis.fetch = (url, init) =>
  direct(url, { ...init, signal: init?.signal ?? AbortSignal.timeout(PATIENCE_MS) });

/** Basic SSRF guard for user-supplied URLs. */
export function assertPublicHttpUrl(raw: string): URL {
  const url = new URL(raw);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("Only http(s) URLs");
  const host = url.hostname;
  if (
    host === "localhost" ||
    host.endsWith(".local") ||
    /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    host === "::1"
  ) {
    throw new Error("Private addresses are not allowed");
  }
  return url;
}
