import { dressed, flatten, inOrder, sound, turned, type Look, type Pixels, type Point, type Quad } from "@/core/scan";

/** Finding the page and making it flat, off the page's own thread. Only the finding needs OpenCV. */
declare function importScripts(...u: string[]): void;
/* eslint-disable @typescript-eslint/no-explicit-any -- OpenCV's own shape, used in one function */
const CV = "https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.min.js";
let cv: Promise<any> | null = null;
const opencv = () => (cv ??= (async () => {
  importScripts(CV); const c = (self as any).cv, m = c instanceof Promise ? await c : c;
  if (!m.Mat) await new Promise<void>((ok) => { m.onRuntimeInitialized = () => ok(); });
  // A module that has a then of its own would be awaited for ever.
  return { m };
})().catch((e) => { cv = null; throw e; }));

async function find(p: Pixels): Promise<Quad | null> {
  const { m: c } = await opencv(), keep: { delete(): void }[] = [], hold = <T extends { delete(): void }>(x: T) => { keep.push(x); return x; };
  try {
    const src = hold(c.matFromImageData(p)), grey = hold(new c.Mat()), soft = hold(new c.Mat()), edge = hold(new c.Mat()), k = hold(c.Mat.ones(3, 3, c.CV_8U)); let best: { q: Quad; area: number } | null = null;
    c.cvtColor(src, grey, c.COLOR_RGBA2GRAY); c.GaussianBlur(grey, soft, new c.Size(5, 5), 0);
    for (const way of [[40, 120], [75, 200], [15, 60], "light"] as const) {
      if (way === "light") c.threshold(soft, edge, 0, 255, c.THRESH_BINARY + c.THRESH_OTSU); else { c.Canny(soft, edge, way[0], way[1]); c.dilate(edge, edge, k, new c.Point(-1, -1), 2); c.erode(edge, edge, k, new c.Point(-1, -1), 1); }
      const list = new c.MatVector(), tree = new c.Mat();
      c.findContours(edge, list, tree, c.RETR_LIST, c.CHAIN_APPROX_SIMPLE);
      for (let i = 0; i < list.size(); i++) {
        const one = list.get(i), hull = new c.Mat(), four = new c.Mat();
        if (one.rows > 3 && c.contourArea(one) > p.width * p.height * 0.08) {
          c.convexHull(one, hull); const round = c.arcLength(hull, true);
          for (const by of [0.02, 0.035, 0.05]) { c.approxPolyDP(hull, four, by * round, true); if (four.rows === 4) break; }
          if (four.rows === 4) {
            const q = inOrder([0, 1, 2, 3].map((j) => [four.data32S[j * 2] / p.width, four.data32S[j * 2 + 1] / p.height] as Point)), area = c.contourArea(four) / (p.width * p.height);
            // The edge of the photograph itself is not a page.
            if (area < 0.97 && sound(q) && (!best || area > best.area)) best = { q, area };
          }
        }
        one.delete(); hull.delete(); four.delete();
      }
      list.delete(); tree.delete();
    }
    return (best as { q: Quad } | null)?.q ?? null;
  } finally { keep.forEach((x) => x.delete()); }
}

self.onmessage = async (e: MessageEvent<{ id: number; op: "find"; image: Pixels } | { id: number; op: "flat"; image: Pixels; quad: Quad; look: Look; turn: number }>) => {
  const m = e.data;
  try {
    if (m.op === "find") return self.postMessage({ id: m.id, ok: true, quad: await find(m.image) });
    const out = turned(dressed(flatten(m.image, m.quad), m.look), m.turn);
    (self as unknown as Worker).postMessage({ id: m.id, ok: true, image: out }, [out.data.buffer as ArrayBuffer]);
  } catch (err) { self.postMessage({ id: m.id, ok: false, error: String((err as Error)?.message ?? err) }); }
};
export {};
