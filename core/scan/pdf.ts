import type { Word } from "./index";

export interface Leaf { jpeg: Uint8Array; width: number; height: number; words: Word[] }
const hex = (s: string) => Array.from({ length: s.length }, (_, i) => s.charCodeAt(i).toString(16).padStart(4, "0")).join("");
const f = (n: number) => (Math.round(n * 100) / 100).toString();

/**
 * Scanned pages as one PDF. Each is its picture, with the words that were read
 * laid over it unseen, so they can be picked, copied and found in any reader
 * and in any script.
 */
export function asPdf(pages: Leaf[], title: string): Uint8Array {
  const enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let size = 0;
  const put = (d: Uint8Array | string) => { const b = typeof d === "string" ? enc.encode(d) : d; parts.push(b); size += b.length; };
  const obj = (n: number, head: string, body?: Uint8Array) => { at[n] = size; put(`${n} 0 obj\n${body ? head.replace("<<", `<< /Length ${body.length}`) : head}\n`); if (body) { put("stream\n"); put(body); put("\nendstream\n"); } put("endobj\n"); };
  put("%PDF-1.5\n"); put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const first = 7, kid = (i: number) => first + i * 3;
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${kid(i)} 0 R`).join(" ")}] >>`);
  // A font with no shapes in it: every code is its own letter, and each is half as wide as it is tall.
  obj(3, "<< /Type /Font /Subtype /Type0 /BaseFont /Unseen /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 5 0 R >>");
  obj(4, "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Unseen /CIDToGIDMap /Identity /DW 500 /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor << /Type /FontDescriptor /FontName /Unseen /Flags 4 /FontBBox [0 0 500 1000] /ItalicAngle 0 /Ascent 1000 /Descent 0 /CapHeight 1000 /StemV 80 >> >>");
  obj(5, "<< >>", enc.encode("/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /U def /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfrange <0000> <FFFF> <0000> endbfrange endcmap end end"));
  obj(6, `<< /Title <feff${hex(title)}> >>`);
  pages.forEach((p, i) => {
    const wide = p.width > p.height ? 842 : 595, k = wide / p.width, tall = p.height * k, n = kid(i);
    const words = p.words.filter((w) => w.text && w.w > 0 && w.h > 0).map((w) => { const h = Math.max(1, w.h * tall); return `${f(h)} Tf ${f((100 * w.w * wide) / (w.text.length * 0.5 * h))} Tz 1 0 0 1 ${f(w.x * wide)} ${f(tall - (w.y + w.h) * tall)} Tm <${hex(w.text)}0020> Tj`; });
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(wide)} ${f(tall)}] /Contents ${n + 1} 0 R /Resources << /XObject << /P ${n + 2} 0 R >> /Font << /F 3 0 R >> >> >>`);
    obj(n + 1, "<< >>", enc.encode(`q ${f(wide)} 0 0 ${f(tall)} 0 0 cm /P Do Q${words.length ? `\nBT 3 Tr\n${words.map((w) => `/F ${w}`).join("\n")}\nET` : ""}`));
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode >>`, p.jpeg);
  });
  const count = first + pages.length * 3, start = size;
  put(`xref\n0 ${count}\n0000000000 65535 f \n${Array.from({ length: count - 1 }, (_, i) => `${String(at[i + 1]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${count} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${start}\n%%EOF\n`);
  const out = new Uint8Array(size); let o = 0; for (const b of parts) { out.set(b, o); o += b.length; } return out;
}
