/** A request's body, or null once it is longer than it has any business being. */
export async function readUpTo(req: Request, max: number): Promise<string | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const from = req.body?.getReader();
  if (!from) return "";
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await from.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { await from.cancel().catch(() => undefined); return null; }
    parts.push(value);
  }
  return Buffer.concat(parts).toString("utf8");
}
