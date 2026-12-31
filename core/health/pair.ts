/**
 * The link that sets a phone up in one go, in the format Life Dashboard reads:
 * https://owen282000.com/life-dashboard/protocol/spec/pairing/
 *
 * Everything private comes after the #, which a browser keeps to itself and
 * never sends. The app shows what the link will change and asks first.
 */
const PAGE = "https://owen282000.github.io/life-dashboard-companion-app/pair";
export function pairLink(url: string, secret: string, name = "SAGE", sources = ["health_connect"]): string {
  return `${PAGE}#${Object.entries({ v: "1", url, secret, name, sources: sources.join(",") }).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}`;
}
/** The app insists on one, to sign what it sends. SAGE goes by the key in the address, so any good one will do. */
export const pairSecret = (): string => [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
