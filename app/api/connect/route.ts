import { NextResponse } from "next/server";
import { isApp } from "@/core/connect/apps";
import { join, listLinks } from "@/core/connect/store";
import { appUrl } from "@/infrastructure/integrations/google";

export const maxDuration = 30;

export async function GET() {
  try { return NextResponse.json({ ok: true, data: await listLinks() }); }
  catch { return NextResponse.json({ ok: false, error: "Couldn't read your apps." }, { status: 500 }); }
}

/** Connect one. What was pasted is tried, sealed and never sent back. */
export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as { app?: unknown; fields?: Record<string, unknown> } | null;
  if (!isApp(b?.app) || typeof b?.fields !== "object" || !b.fields) return NextResponse.json({ ok: false, error: "Nothing to connect." }, { status: 400 });
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  const home = process.env.APP_URL ? appUrl() : host && !/^(?:localhost|127\.)/.test(host) ? `https://${host}` : appUrl();
  try {
    const r = await join(b.app, b.fields, home);
    return r.ok ? NextResponse.json({ ok: true, data: r.link }) : NextResponse.json(r, { status: 400 });
  } catch { return NextResponse.json({ ok: false, error: "Couldn't connect that just now." }, { status: 500 }); }
}
