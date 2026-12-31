/** What a song says about itself: the ID3 block at the front of an MP3. */
export interface Tags { title?: string; artist?: string; album?: string; cover?: { type: string; data: Uint8Array } }

const read = (b: Uint8Array, kind: number): string => {
  const how = kind === 1 ? (b[0] === 0xfe ? "utf-16be" : "utf-16le") : kind === 2 ? "utf-16be" : kind === 3 ? "utf-8" : "windows-1252";
  return new TextDecoder(how).decode(b).replace(/^\uFEFF/, "").split("\0")[0].trim();
};

export function readTags(b: Uint8Array): Tags {
  const out: Tags = {};
  if (b.length < 20 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33 || (b[3] !== 3 && b[3] !== 4)) return out;
  const sync = (i: number) => (b[i] << 21) | (b[i + 1] << 14) | (b[i + 2] << 7) | b[i + 3], plain = (i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
  const end = Math.min(b.length, 10 + sync(6)); let i = 10;
  if (b[5] & 0x40) i += b[3] === 4 ? sync(10) : plain(10) + 4;
  while (i + 10 < end && b[i]) {
    const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]), len = b[3] === 4 ? sync(i + 4) : plain(i + 4), from = i + 10;
    // A picture can run past what was read. What came before it still counts.
    if (len <= 0 || from + len > end) break;
    const d = b.subarray(from, from + len);
    if (id === "TIT2") out.title = read(d.subarray(1), d[0]); else if (id === "TPE1") out.artist = read(d.subarray(1), d[0]); else if (id === "TALB") out.album = read(d.subarray(1), d[0]);
    else if (id === "APIC" && !out.cover) {
      let k = 1; while (k < d.length && d[k]) k++;
      const type = read(d.subarray(1, k), 0).toLowerCase(); k += 2;
      if (d[0] === 1 || d[0] === 2) { while (k + 1 < d.length && (d[k] || d[k + 1])) k += 2; k += 2; } else { while (k < d.length && d[k]) k++; k++; }
      if (/^image\/(jpe?g|png|webp)$/.test(type) && k < d.length) out.cover = { type, data: d.slice(k) };
    }
    i = from + len;
  }
  for (const k of ["title", "artist", "album"] as const) if (!out[k]) delete out[k];
  return out;
}

/** "03 - Asha Bhosle - Dum Maro Dum.mp3" when the file says nothing itself. */
export function fromName(file: string): { title: string; artist: string } {
  const s = file.replace(/\.[a-z0-9]{2,4}$/i, "").replace(/_/g, " ").replace(/^\d{1,3}[\s.\-]+(?=\D)/, "").replace(/\s+/g, " ").trim(), m = s.match(/^(.{1,60}?) [-–] (.+)$/);
  return m ? { artist: m[1].trim(), title: m[2].trim() } : { artist: "", title: s || file };
}

/** The next one, or null at the end. A shuffled queue is dealt once and then followed. */
export function step(order: string[], at: string | null, by: 1 | -1, round: boolean): string | null {
  if (!order.length) return null;
  const i = at === null ? -1 : order.indexOf(at); if (i < 0) return order[0];
  const n = i + by; return n >= 0 && n < order.length ? order[n] : round ? order[(n + order.length) % order.length] : null;
}
export function deal<T>(xs: T[], first: T | null, r: () => number = Math.random): T[] {
  const a = xs.filter((x) => x !== first);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return first !== null && xs.includes(first) ? [first, ...a] : a;
}
