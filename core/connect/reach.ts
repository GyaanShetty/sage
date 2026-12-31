import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import type { Call } from "./send";

/**
 * Requests to an address somebody typed.
 *
 * The server sits inside a network the user does not, so an address that leads
 * back into it is refused: by name, by number, and by what the name turns out
 * to be. Redirects are not followed, since that is the way round all three.
 */
const FIXED = /^(?:api\.telegram\.org|api\.notion\.com|api\.todoist\.com|api\.github\.com|maker\.ifttt\.com|hooks\.slack\.com|hooks\.zapier\.com|(?:(?:ptb|canary)\.)?discord(?:app)?\.com|hook\.(?:[\w-]+\.)?(?:make|integromat)\.com)$/;

export function inside(ip: string): boolean {
  const v = ip.toLowerCase().replace(/^\[|\]$/g, "");
  if (isIP(v) === 4) {
    const [a, b] = v.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b < 128) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b < 32) || (a === 192 && (b === 168 || b === 0)) || (a === 198 && (b === 18 || b === 19));
  }
  const old = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (old) return inside(old[1]);
  // Only what is handed out to the public internet, which is 2000::/3.
  return !/^[23]/.test(v) || v.startsWith("2001:db8") || v.startsWith("2002:");
}

export async function allowed(raw: string, find: (host: string) => Promise<string[]> = async (h) => (await lookup(h, { all: true })).map((a) => a.address)): Promise<string | null> {
  let u: URL;
  try { u = new URL(raw); } catch { return "That isn't an address."; }
  if (u.protocol !== "https:") return "It has to be an https address.";
  if (u.username || u.password) return "Leave the name and password out of the address.";
  if (u.port && u.port !== "443") return "Only the usual https port is allowed.";
  if (FIXED.test(u.hostname)) return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? inside(host) : /(?:^|\.)(?:localhost|local|internal|lan|home|arpa)$/i.test(host) || !host.includes(".")) return "That address is inside a private network.";
  if (isIP(host)) return null;
  const ips = await find(host).catch(() => [] as string[]);
  if (!ips.length) return "Nothing answers at that address.";
  return ips.some(inside) ? "That address is inside a private network." : null;
}

export interface Answer { status: number; body: Record<string, unknown> | null; refused?: string }
export async function reach(call: Call, ms = 10_000): Promise<Answer> {
  const no = await allowed(call.url);
  if (no) return { status: 0, body: null, refused: no };
  try {
    const r = await fetch(call.url, { method: call.method, headers: call.headers, body: call.body, redirect: "manual", signal: AbortSignal.timeout(ms), cache: "no-store" });
    const text = (await r.text()).slice(0, 200_000);
    let body: Record<string, unknown> | null = null;
    try { body = JSON.parse(text) as Record<string, unknown>; } catch { /* plenty of them just say ok */ }
    return { status: r.status, body };
  } catch { return { status: 0, body: null }; }
}
