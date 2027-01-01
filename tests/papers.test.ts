import test from "node:test";
import assert from "node:assert/strict";
import { flow, nameOf, passageMd, placeOf, seekIn, strips } from "@/core/reader";
import { dressed, flatten, inOrder, paragraphs, receipt, sizeOf, sound, tidy, turned, WHOLE, type Pixels, type Quad } from "@/core/scan";
import { asPdf } from "@/core/scan/pdf";

test("picked words become one strip a line, and columns stay apart", () => {
  const page = { left: 100, top: 50, width: 500, height: 700 };
  const s = strips([{ left: 150, top: 100, width: 80, height: 12 }, { left: 232, top: 101, width: 60, height: 12 }, { left: 150, top: 118, width: 140, height: 12 }, { left: 420, top: 118, width: 90, height: 12 }], page);
  assert.equal(s.length, 3); assert.deepEqual(s[0], [0.1, 0.0714, 0.284, 0.0186]);
  assert.deepEqual(strips([{ left: 0, top: 0, width: 10, height: 10 }], page), []);
});
test("a passage off a page reads as a sentence", () => {
  assert.equal(flow("The thermo-\ndynamic limit is\nreached"), "The thermodynamic limit is reached");
  assert.equal(flow("Anglo-\nSaxon"), "Anglo- Saxon");
});
test("finding doesn't mind case, accents or how the spaces fell", () => {
  const h = seekIn(["Nothing here", "The  Schrödinger\nequation, again SCHRODINGER"], "schrodinger");
  assert.deepEqual(h.map((x) => x.page), [2, 2]); assert.match(h[0].said, /Schrödinger equation/);
  assert.deepEqual(seekIn(["abc"], "a"), []);
});
test("names and the way back", () => {
  assert.equal(nameOf("Organic_Chemistry  4e.pdf"), "Organic Chemistry 4e"); assert.equal(nameOf(".pdf"), "Untitled");
  assert.match(passageMd("a\nb", 12, placeOf("x", 12, "h")), /^> a b\n\n\[Page 12\]\(\/reader\?id=x&p=12&h=h\)$/);
});

const make = (w: number, h: number, f: (x: number, y: number) => number): Pixels => { const data = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = f(x, y), i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255; } return { data, width: w, height: h }; };
const at = (p: Pixels, x: number, y: number) => p.data[(Math.floor(y * p.height) * p.width + Math.floor(x * p.width)) * 4];
test("corners in any order, and a bent shape is not a page", () => {
  const q: Quad = [[0.1, 0.1], [0.9, 0.15], [0.85, 0.9], [0.12, 0.8]];
  assert.deepEqual(inOrder([q[2], q[0], q[3], q[1]]), q); assert.ok(sound(q));
  assert.ok(!sound([[0.1, 0.1], [0.9, 0.1], [0.3, 0.3], [0.1, 0.9]])); assert.ok(!sound([[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]));
});
test("a slanted page comes out flat, with each corner where it belongs", () => {
  // Left of the line from (20,0) to (60,100) is dark, so a page cut along that line is light all over.
  const p = make(200, 100, (x, y) => (x < 20 + y * 0.4 ? 10 : 240)), out = flatten(p, [[0.12, 0.02], [0.9, 0.02], [0.9, 0.98], [0.32, 0.98]]);
  for (const [x, y] of [[0.03, 0.03], [0.03, 0.97], [0.97, 0.5]]) assert.ok(at(out, x, y) > 200, `${x},${y}`);
  assert.deepEqual(sizeOf(WHOLE, 4000, 3000, 2000), { width: 2000, height: 1500 });
  const same = flatten(p, WHOLE); assert.ok(Math.abs(at(same, 0.05, 0.5) - 10) < 3);
});
test("turned four times, it is itself", () => {
  const p = make(7, 4, (x, y) => x * 30 + y), one = turned(p, 1);
  assert.deepEqual([one.width, one.height], [4, 7]); assert.equal(one.data[3 * 4], p.data[0], "the top left goes to the top right");
  assert.deepEqual([...turned(turned(one, 1), 2).data], [...p.data]);
});
test("a shadow comes off and the writing stays", () => {
  const p = make(300, 300, (x, y) => (x % 30 < 3 && y % 30 < 20 ? 0.25 : 1) * (x < 150 ? 220 : 110)), c = dressed(p, "clean"), k = dressed(p, "ink");
  for (const out of [c, k]) { assert.ok(out.data[(10 * 300 + 15) * 4] > 235, "lit paper"); assert.ok(out.data[(10 * 300 + 285) * 4] > 235, "paper in shadow"); assert.ok(out.data[(100 * 300 + 271) * 4] < 110, "ink in shadow"); }
});
test("lines broken by paper are joined, and lists are left alone", () => {
  assert.equal(tidy("The first law says that energy is con-\nserved in every closed system there is\nand always.\n\n1. One\n2. Two"), "The first law says that energy is conserved in every closed system there is and always.\n\n1. One\n2. Two");
});
test("the gaps between lines say where a paragraph ends", () => {
  const l = (text: string, y: number) => ({ text, y, h: 20 });
  assert.equal(paragraphs([l("Title |", 0), l("Plants make sugar out of light, water and", 60), l("| carbon dioxide.", 90), l("The next one starts here and goes on for", 145), l("a while.", 175), l("|", 200)]), "Title\n\nPlants make sugar out of light, water and carbon dioxide.\n\nThe next one starts here and goes on for a while.");
});
test("a receipt's total is the one that was paid", () => {
  assert.deepEqual(receipt("SRI KRISHNA BHAVAN\nGST No 29ABC\nIdli 2 80.00\nSub Total 380.00\nCGST 9.50\nGrand Total Rs. 1,399.00\nCash 2000"), { amount: 1399, who: "SRI KRISHNA BHAVAN" });
  assert.equal(receipt("Shop\nTotal items 4\nTotal 250").amount, 250); assert.equal(receipt("Thank you").amount, null);
});
test("a scan saved as a PDF opens, and its words can be read in any script", async () => {
  // One grey dot, as small as a JPEG gets.
  const jpeg = new Uint8Array(Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAA//EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AN//Z", "base64"));
  const leaf = { jpeg, width: 1000, height: 1400, words: [{ text: "Energy", x: 0.1, y: 0.1, w: 0.2, h: 0.03 }, { text: "ऊर्जा", x: 0.4, y: 0.1, w: 0.1, h: 0.03 }] };
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs"), doc = await getDocument({ data: asPdf([leaf, leaf], "Notes (अ)"), verbosity: 0 }).promise;
  assert.equal(doc.numPages, 2); assert.equal(((await doc.getMetadata()).info as { Title: string }).Title, "Notes (अ)");
  const items = (await (await doc.getPage(2)).getTextContent()).items as { str: string; transform: number[]; width: number }[], all = items.map((i) => i.str).join("");
  assert.match(all, /Energy/); assert.match(all, /ऊर्जा/); assert.ok(Math.abs(items[0].transform[4] - 59.5) < 0.1);
  await doc.loadingTask.destroy();
});
