import { everyNote } from "@/core/brain/store";
import { docToMd } from "@/core/brain/md";
import { zip } from "@/core/brain/zip";
import { cleanFolder, freeTitle } from "@/core/brain";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Every note as a Markdown file, in its folder. Any other notes app can open it. */
export async function GET() {
  try {
    const { notes, shelf } = await everyNote(), used: { title: string }[] = [];
    const files = notes.map((n) => {
      const safe = (n.title || "Untitled").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 100) || "Untitled";
      const folder = n.kind === "journal" ? "Daily" : cleanFolder(shelf[n.id]?.folder ?? "").replace(/[\\:*?"<>|]+/g, " "), name = n.kind === "journal" && n.journalDate ? n.journalDate.slice(0, 10) : safe;
      const path = freeTitle(used, folder ? `${folder}/${name}` : name); used.push({ title: path });
      return { path: `${path}.md`, text: docToMd(n.content) };
    });
    return new Response(zip(files), { headers: { "content-type": "application/zip", "content-disposition": 'attachment; filename="sage-notes.zip"', "cache-control": "no-store" } });
  } catch (e) { return Response.json({ ok: false, error: (e as Error).message }, { status: 503 }); }
}
