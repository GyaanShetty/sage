/** A zip with nothing squeezed: text is small, and this needs no library. */
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
export const crc = (b: Uint8Array) => { let c = 0xffffffff; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export function zip(files: { path: string; text: string }[]): Uint8Array<ArrayBuffer> {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], index: Uint8Array[] = [];
  let at = 0;
  const head = (size: number, set: (d: DataView) => void) => { const b = new Uint8Array(size); set(new DataView(b.buffer)); return b; };
  for (const f of files) {
    const name = enc.encode(f.path), body = enc.encode(f.text), sum = crc(body);
    // Bit 11 says the name is UTF-8. The date is the first of 1980, which means unset.
    const common = (d: DataView, o: number) => { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint16(o + 8, 33, true); d.setUint32(o + 10, sum, true); d.setUint32(o + 14, body.length, true); d.setUint32(o + 18, body.length, true); d.setUint16(o + 22, name.length, true); };
    index.push(head(46, (d) => { d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); common(d, 6); d.setUint32(42, at, true); }), name);
    const local = head(30, (d) => { d.setUint32(0, 0x04034b50, true); common(d, 4); });
    parts.push(local, name, body); at += local.length + name.length + body.length;
  }
  const size = index.reduce((n, b) => n + b.length, 0);
  const all = [...parts, ...index, head(22, (d) => { d.setUint32(0, 0x06054b50, true); d.setUint16(8, files.length, true); d.setUint16(10, files.length, true); d.setUint32(12, size, true); d.setUint32(16, at, true); })];
  const out = new Uint8Array(all.reduce((n, b) => n + b.length, 0)); let o = 0;
  for (const b of all) { out.set(b, o); o += b.length; }
  return out;
}
