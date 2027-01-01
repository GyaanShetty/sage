import { NextResponse } from "next/server";
import { addNote, addToToday, bringIn, fitRoom, freeName, join, noteBy, readBrain, rename, shelve, todayNote } from "@/core/brain/store";
import { mdToDoc } from "@/core/brain/md";

export const dynamic = "force-dynamic";
export const maxDuration = 30;
const no = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });
const yes = (data: unknown) => NextResponse.json({ ok: true, data }, { headers: { "cache-control": "no-store" } });
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;
const str = (v: unknown, most = 200_000) => (typeof v === "string" ? v.slice(0, most) : "");

/** Every note, day and board, with what joins them. `?brief=1` leaves out the words. */
export async function GET(req: Request) {
  try {
    const all = await readBrain();
    return yes(new URL(req.url).searchParams.get("brief") ? all.map((e) => ({ ...e, text: e.text.slice(0, 90) })) : fitRoom(all));
  } catch (e) { return no((e as Error).message, 503); }
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b) return no("Nothing to do.");
  const id = str(b.id, 80);
  try {
    switch (b.op) {
      case "add": {
        const made = UUID.test(str(b.id)) ? str(b.id) : undefined, had = made ? await noteBy(made) : null;
        return yes(had ?? await addNote(await freeName(str(b.title, 200)), mdToDoc(str(b.md)), str(b.folder, 200), made));
      }
      case "today": {
        // One that waited for a connection still belongs to the day it was written.
        const day = b.late && /^\d{4}-\d\d-\d\d$/.test(str(b.day)) && Math.abs(Date.now() - Date.parse(str(b.day))) < 60 * 86_400_000 ? new Date(`${str(b.day)}T00:00:00Z`) : undefined, made = UUID.test(str(b.id)) ? str(b.id) : undefined;
        return yes(str(b.md).trim() ? await addToToday(str(b.md), b.late === true, day, made) : await todayNote(day, made));
      }
      case "rename": return id ? yes(await rename(id, str(b.title, 200))) : no("Which one?");
      case "join": return id && str(b.title).trim() ? yes({ joined: await join(id, str(b.title, 200)) }) : no("Which one?");
      case "shelve":
        if (!id) return no("Which one?");
        await shelve(id, { ...(typeof b.folder === "string" ? { folder: b.folder } : {}), ...(typeof b.pinned === "boolean" ? { pinned: b.pinned } : {}) });
        return yes(null);
      case "import": {
        const files = (Array.isArray(b.files) ? b.files : []).map((f) => ({ path: str(f?.path, 400), text: str(f?.text, 400_000) })).filter((f) => f.path).slice(0, 200);
        return files.length ? yes(await bringIn(files)) : no("There were no notes in that.");
      }
      default: return no("Not something this can do.");
    }
  } catch (e) { return no((e as Error).message, 500); }
}
