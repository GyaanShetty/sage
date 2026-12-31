/**
 * Panels are pictures: a canvas each, hung in the room as a flat sheet.
 *
 * What can be pressed is written down as it is drawn, so the picture and the
 * places that work can't disagree. Sizes are in the panel's own units, 640 across.
 */
export const WIDE = 640, FINE = 2;
export interface Spot { x: number; y: number; w: number; h: number; id: string }
export interface Sheet { title: string; tall: number; /** Drawn again when the finger moves onto something else. */ draw: (p: Pen) => void; press?: (id: string) => void; /** The same in words, for a screen reader. */ words: string[]; href: string }

const INK = "#f2f2f0", DIM = "#a8a8a8", RAISE = "#2c2c2c", SUNK = "#0b0b0b";
export class Pen {
  spots: Spot[] = [];
  constructor(private g: CanvasRenderingContext2D, private font: string, public tall: number, private hot: string | null) {}
  begin() { const g = this.g; g.setTransform(FINE, 0, 0, FINE, 0, 0); g.clearRect(0, 0, WIDE, this.tall); this.box(0, 0, WIDE, this.tall, 36, "rgb(22 22 22 / .94)"); }
  box(x: number, y: number, w: number, h: number, r: number, fill: string) { const g = this.g; g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2)); g.fill(); }
  text(s: string, x: number, y: number, o: { size?: number; weight?: number; tone?: "ink" | "dim" | "up" | "down"; right?: boolean; max?: number } = {}): number {
    const g = this.g, { size = 28, weight = 400, tone = "ink", right, max = WIDE - 72 } = o;
    g.font = `${weight} ${size}px ${this.font}`; g.fillStyle = tone === "ink" ? INK : tone === "dim" ? DIM : tone === "up" ? "#4cc38a" : "#e5484d"; g.textAlign = right ? "right" : "left"; g.textBaseline = "alphabetic";
    let t = s; if (g.measureText(t).width > max) { while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1); t = `${t.trimEnd()}…`; }
    g.fillText(t, x, y); return g.measureText(t).width;
  }
  head(s: string, right = "") { this.text(s, 36, 62, { size: 30, weight: 500, max: 340 }); if (right) this.text(right, WIDE - 36, 62, { size: 25, tone: "dim", right: true, max: 220 }); }
  bar(x: number, y: number, w: number, of: number) { this.box(x, y, w, 10, 5, SUNK); if (of > 0) this.box(x, y, Math.max(10, w * Math.min(1, of)), 10, 5, INK); }
  line(y: number) { this.g.fillStyle = "rgb(255 255 255 / .09)"; this.g.fillRect(36, y, WIDE - 72, 1.5); }
  button(id: string, s: string, x: number, y: number, w: number, h = 68) {
    const on = this.hot === id; this.box(x, y, w, h, h / 2, on ? INK : RAISE);
    const g = this.g; g.font = `500 26px ${this.font}`; g.fillStyle = on ? "#101010" : INK; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(s, x + w / 2, y + h / 2 + 1, w - 24);
    this.spots.push({ id, x, y, w, h });
  }
  tick(id: string, x: number, y: number, r: number, done: boolean, row: { w: number; h: number }) {
    const g = this.g, on = this.hot === id; g.lineWidth = 3; g.strokeStyle = on || done ? INK : DIM; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
    if (done || on) { g.fillStyle = done ? INK : "rgb(255 255 255 / .2)"; g.fill(); g.strokeStyle = done ? "#101010" : INK; g.lineCap = "round"; g.beginPath(); g.moveTo(x - r * 0.42, y); g.lineTo(x - r * 0.08, y + r * 0.36); g.lineTo(x + r * 0.46, y - r * 0.36); g.stroke(); }
    this.spots.push({ id, x: x - r - 12, y: y - row.h / 2, w: row.w, h: row.h });
  }
}
export const spotAt = (spots: Spot[], x: number, y: number): string | null => spots.find((s) => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h)?.id ?? null;
