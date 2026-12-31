import { clamp } from "./shapes";

const KEY = "sage-hero-photo", MOST = 560;

/** A photo made small, grey and full of contrast, which is all that characters can show. It never leaves the browser. */
export async function photoFrom(f: Blob): Promise<string> {
  const im = await createImageBitmap(f), k = Math.min(1, MOST / Math.max(im.width, im.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k));
  const x = c.getContext("2d", { willReadFrequently: true })!; x.drawImage(im, 0, 0, c.width, c.height); im.close();
  const d = x.getImageData(0, 0, c.width, c.height), many = new Uint32Array(256), grey = new Uint8Array(c.width * c.height);
  for (let i = 0; i < grey.length; i++) { grey[i] = d.data[i * 4] * 0.3 + d.data[i * 4 + 1] * 0.59 + d.data[i * 4 + 2] * 0.11; many[grey[i]]++; }
  let sum = 0, lo = 0, hi = 255;
  for (let i = 0; i < 256; i++) { sum += many[i]; if (sum < grey.length * 0.03) lo = i; if (sum < grey.length * 0.97) hi = i; }
  for (let i = 0; i < grey.length; i++) { const v = clamp((grey[i] - lo) / Math.max(1, hi - lo)) * 255; d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0);
  return c.toDataURL("image/jpeg", 0.8);
}
export const keptPhoto = { read: () => { try { return localStorage.getItem(KEY) ?? ""; } catch { return ""; } }, write: (s: string) => { try { if (s) localStorage.setItem(KEY, s); else localStorage.removeItem(KEY); return true; } catch { return false; } } };
