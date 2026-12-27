import { ink } from "@/features/reactor/draw";
import type { Project } from "@/lib/space";

interface Face { z: number; path: Path2D; light: number }

/**
 * A glass block standing on (or hanging under) the ground.
 *
 * Faces are drawn far to near and only faintly filled, so what is behind stays
 * visible. `floors` are the lines round it, which is what gives height a scale.
 */
export function block(ctx: CanvasRenderingContext2D, at: Project, b: { x: number; z: number; half: number; y0: number; y1: number }, o: { rgb: string; a: number; floors?: number; lit?: boolean }): void {
  const { x, z, half: r, y0, y1 } = b, c = [[-r, -r], [r, -r], [r, r], [-r, r]] as const;
  const lo = c.map(([a, d]) => at(x + a, y0, z + d)), hi = c.map(([a, d]) => at(x + a, y1, z + d));
  const faces: Face[] = c.map((_, i) => {
    const j = (i + 1) % 4, p = new Path2D();
    p.moveTo(lo[i].x, lo[i].y); p.lineTo(lo[j].x, lo[j].y); p.lineTo(hi[j].x, hi[j].y); p.lineTo(hi[i].x, hi[i].y); p.closePath();
    return { z: (lo[i].z + lo[j].z) / 2, path: p, light: i % 2 ? 0.16 : 0.1 };
  });
  const cap = new Path2D(); hi.forEach((p, i) => (i ? cap.lineTo(p.x, p.y) : cap.moveTo(p.x, p.y))); cap.closePath();
  faces.sort((p, q) => q.z - p.z).forEach((f, i) => {
    const near = i > 1;
    ctx.fillStyle = ink(o.rgb, f.light * (near ? 1.5 : 0.7) * o.a); ctx.fill(f.path);
    ctx.lineWidth = 1; ctx.strokeStyle = ink(o.rgb, (near ? 0.85 : 0.22) * o.a); ctx.stroke(f.path);
  });
  const n = o.floors ?? 0;
  if (n > 1) {
    ctx.beginPath();
    for (let k = 1; k < n; k++) {
      const y = y0 + ((y1 - y0) * k) / n;
      const ring = c.map(([a, d]) => at(x + a, y, z + d));
      for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if ((lo[i].z + lo[j].z) / 2 > at(x, y0, z).z) continue; ctx.moveTo(ring[i].x, ring[i].y); ctx.lineTo(ring[j].x, ring[j].y); }
    }
    ctx.strokeStyle = ink(o.rgb, 0.24 * o.a); ctx.stroke();
  }
  ctx.fillStyle = ink(o.rgb, (o.lit ? 0.75 : 0.34) * o.a); ctx.fill(cap); ctx.strokeStyle = ink(o.rgb, o.a); ctx.lineWidth = o.lit ? 1.6 : 1; ctx.stroke(cap);
}
