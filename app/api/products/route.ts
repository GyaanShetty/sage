import { NextResponse } from "next/server";
import { dropAny, look, readCards, saveMove, saveProduct, saveWork } from "@/core/products/store";
import { listWritableRepos } from "@/infrastructure/integrations/github";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const no = (e: unknown, status = 500) => NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status });

export async function GET(req: Request) {
  try {
    if (new URL(req.url).searchParams.get("view") === "repos") {
      const list = await listWritableRepos(40);
      return NextResponse.json({ ok: true, data: { connected: !!process.env.GITHUB_TOKEN, repos: list.map((r) => ({ name: r.name, full: r.full_name, pushed: r.pushed_at, language: r.language })) } });
    }
    return NextResponse.json({ ok: true, data: await readCards() });
  } catch (e) { return no(e); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return no("Invalid", 400);
  try {
    if (b.action === "look") { const r = await look(typeof b.id === "string" ? b.id : undefined); return NextResponse.json({ ok: true, data: { looked: r.length, down: r.filter((x) => !x.now.up).length } }); }
    if (b.action === "work") return NextResponse.json({ ok: true, data: { id: await saveWork(b) } });
    if (b.action === "move") return NextResponse.json({ ok: true, data: { id: await saveMove(b) } });
    if (b.action === "many" && Array.isArray(b.repos)) {
      const ids = [];
      for (const r of (b.repos as unknown[]).slice(0, 20)) if (typeof r === "string") ids.push(await saveProduct({ name: r.split("/").pop(), repo: r, sort: "app", stage: "building" }));
      return NextResponse.json({ ok: true, data: { ids } });
    }
    return NextResponse.json({ ok: true, data: { id: await saveProduct(b) } });
  } catch (e) { return no(e, 422); }
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return no("id required", 400);
  try { return NextResponse.json({ ok: await dropAny(id) }); } catch (e) { return no(e); }
}
