import type { FileUIPart } from "ai";

const SIDE = 1400, MOST = 2_600_000;

const asUrl = (f: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(new Error("That file could not be read.")); r.readAsDataURL(f); });

/** A phone photograph is ten times what the server takes and what the model needs. */
export async function shrink(file: File): Promise<FileUIPart> {
  if (file.type.startsWith("image/")) {
    const pic = await createImageBitmap(file).catch(() => { throw new Error(`${file.name || "That picture"} is in a format this browser can't open.`); });
    const by = Math.min(1, SIDE / Math.max(pic.width, pic.height)), c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(pic.width * by)); c.height = Math.max(1, Math.round(pic.height * by));
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height); pic.close();
    return { type: "file", mediaType: "image/jpeg", filename: file.name || "photo.jpg", url: c.toDataURL("image/jpeg", 0.82) };
  }
  if (file.type === "application/pdf") {
    if (file.size > MOST) throw new Error(`${file.name} is too big to send. Two and a half megabytes is the most.`);
    return { type: "file", mediaType: file.type, filename: file.name, url: await asUrl(file) };
  }
  throw new Error("Pictures and PDFs only, for now.");
}

/** What the server takes in one go. */
export const tooMuch = (files: FileUIPart[]) => files.reduce((n, f) => n + f.url.length, 0) > 3_800_000;
