import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { linkKey } from "@/core/health/links";
import { zip } from "@/core/widget/zip";

export const dynamic = "force-dynamic";
const no = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });
const HEAD = { "cache-control": "no-store, private", "x-content-type-options": "nosniff" };

/** The phone's widget as a script, and the browser extension as a zip. Both come with the address and their own key filled in. */
export async function GET(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params, host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  // The address it was fetched from is one that is known to work.
  const home = host ? `${(req.headers.get("x-forwarded-proto") ?? new URL(req.url).protocol).split(",")[0].replace(/:$/, "")}://${host}` : new URL(req.url).origin;
  try {
    const key = await linkKey("glance");
    if (!key) return no("Set SAGE_PASSWORD or KEY_SECRET in Vercel first, so the widget can have a key of its own.", 503);
    const own = `const SAGE = ${JSON.stringify({ home, key })};\n`;
    if (what === "script") return new Response(own + (await readFile(path.join(process.cwd(), "ops/widget/scriptable.js"), "utf8")), { headers: { ...HEAD, "content-type": "text/plain; charset=utf-8" } });
    if (what !== "extension") return no("No such thing", 404);
    const dir = path.join(process.cwd(), "ops/extension"), names = (await readdir(dir)).filter((n) => /\.(js|html|css|json|png)$/.test(n));
    const files = await Promise.all(names.map(async (n) => { const data = await readFile(path.join(dir, n)); return { name: `sage-extension/${n}`, data: n === "manifest.json" ? Buffer.from(data.toString("utf8").replaceAll("https://sage.invalid", new URL(home).origin)) : data }; }));
    return new Response(new Uint8Array(zip([...files, { name: "sage-extension/config.js", data: Buffer.from(own) }])), { headers: { ...HEAD, "content-type": "application/zip", "content-disposition": 'attachment; filename="sage-extension.zip"' } });
  } catch (e) { return no((e as Error).message, 500); }
}
