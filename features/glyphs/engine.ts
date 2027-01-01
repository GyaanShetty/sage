import { MARK_PATH } from "./mark-shape";
import { SIGNS, type Sign } from "./signs";
import { CELL, FLY, FLYF, MARBLE, MARBLEF, QUAD, SHOW, source, type Drawn } from "./shaders";
import { along, distances, keyOf, relief, type Area, type Picture } from "./shapes";

type GL = WebGL2RenderingContext;
const TALL = 1.72, FIRST = 32, GLYPHS = 95;

class Prog {
  readonly p: WebGLProgram; private at: Record<string, WebGLUniformLocation | null> = {};
  constructor(private gl: GL, vs: string, fs: string) {
    const p = (this.p = gl.createProgram()!);
    for (const [src, kind] of [[vs, gl.VERTEX_SHADER], [fs, gl.FRAGMENT_SHADER]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); gl.deleteShader(s); }
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error("The picture could not be drawn");
  }
  u(n: string) { return n in this.at ? this.at[n] : (this.at[n] = this.gl.getUniformLocation(this.p, n)); }
  use(tx: Record<string, WebGLTexture | null>) { const { gl } = this; let i = 0; gl.useProgram(this.p); for (const n in tx) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tx[n]); gl.uniform1i(this.u(n), i++); } return this; }
  f(n: string, ...v: number[]) { const l = this.u(n), { gl } = this; if (v.length === 1) gl.uniform1f(l, v[0]); else if (v.length === 2) gl.uniform2f(l, v[0], v[1]); else if (v.length === 3) gl.uniform3f(l, v[0], v[1], v[2]); else gl.uniform4f(l, v[0], v[1], v[2], v[3]); return this; }
}
interface Target { t: WebGLTexture; f: WebGLFramebuffer; w: number; h: number; end: () => void }
/** A picture that has everything it needs to be drawn. */
interface Ready { key: string; id: Picture["id"]; prog?: Prog; t?: WebGLTexture; z: (r: number) => [number, number]; own: boolean }
type Square = [x: number, y: number, glyph: number, light: number, order: number];

const picture = async (src: string) => { const im = new Image(); im.src = src; await im.decode(); return im; };
const paper = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = Math.max(1, w); c.height = Math.max(1, h); return { c, x: c.getContext("2d", { willReadFrequently: true })! }; };

/**
 * A canvas of characters that turn from one picture into the next.
 *
 * Ask for a picture with `to`. `tick` moves it on and draws it. Everything it
 * needs for a picture is fetched and built the first time that one is asked
 * for, and `ahead` does it early so the change never waits.
 */
export class Glyphs {
  /** Where the pointer is, in CSS pixels, and how far along each way. */
  pointer = { x: -999, y: -999, u: 0.5, v: 0.45, on: false };
  jolt = 0;
  /** How much sand is left up top, from 1 to 0. Below nought it runs by itself. */
  level = -1;
  private gl: GL; private made = new Map<string, Promise<Ready>>(); private progs: Record<string, Prog> = {};
  private quad: WebGLBuffer; private air: WebGLBuffer; private atlas: WebGLTexture | null = null; private shape: WebGLTexture | null = null;
  private small!: Target; private cells!: Target; private head?: { p: Prog; z: WebGLTexture; i: WebGLTexture; vb: WebGLBuffer; ib: WebGLBuffer; n: number };
  private n = { x: 1, y: 1 }; private box = { w: 0, h: 0, dpr: 1, cell: 0 }; private rect: [number, number, number, number] = [0, 0, 1, 1]; private area: Area = { x: 0, y: 0, w: 1, h: 1 };
  private now: Ready | null = null; private next: Ready | null = null; private want: { p: Picture; secs: number } | null = null; private turn = 0;
  private k = 0; private secs = 2; private flying = 0; private near: [number, number] = [1, 1]; private away = false;
  private t = 0; private at = 0; private ease = { u: 0.5, v: 0.45 }; private ring = { x: 0, y: 0, r: 0, s: 0 }; private dead = false;
  private fonts: { mono: string; sans: string };

  private constructor(private cv: HTMLCanvasElement, gl: GL) {
    this.gl = gl;
    const css = getComputedStyle(document.body);
    this.fonts = { mono: css.getPropertyValue("--ff-mono").trim() || "monospace", sans: css.getPropertyValue("--ff-mona").trim() || "sans-serif" };
    this.quad = gl.createBuffer()!; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    this.air = gl.createBuffer()!;
    this.progs.cell = new Prog(gl, QUAD, CELL); this.progs.show = new Prog(gl, QUAD, SHOW); this.progs.fly = new Prog(gl, FLY, FLYF);
  }

  /** Nothing, when this browser can't. */
  static async on(cv: HTMLCanvasElement): Promise<Glyphs | null> {
    const gl = cv.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) return null;
    try {
      const g = new Glyphs(cv, gl);
      await Promise.all([document.fonts.load(`600 40px ${g.fonts.mono}`), document.fonts.load(`700 80px ${g.fonts.sans}`)]).catch(() => undefined);
      return g;
    } catch { return null; }
  }
  get lost() { return this.dead || this.gl.isContextLost(); }
  /** In the air between two pictures. */
  get busy() { return !!this.next || this.away; }
  get ready() { return !!this.now || !!this.next; }

  /* ── its size, and the type it is set in ─────────────────────────────── */

  size(w: number, h: number, dpr: number, cell: number, area: Area) {
    if (this.lost || !w || !h) return;
    const b = this.box, same = b.w === w && b.h === h && b.dpr === dpr && b.cell === cell;
    if (same && area.x === this.area.x && area.y === this.area.y && area.w === this.area.w && area.h === this.area.h) return;
    this.box = { w, h, dpr, cell }; this.area = area;
    const { gl, cv } = this, cw = Math.max(3, Math.round(cell * dpr)), ch = Math.round(cell * TALL * dpr), n = (this.n = { x: Math.ceil((w * dpr) / cw), y: Math.ceil((h * dpr) / ch) });
    if (!same) {
      cv.width = n.x * cw; cv.height = n.y * ch; cv.style.width = `${(n.x * cw) / dpr}px`; cv.style.height = `${(n.y * ch) / dpr}px`;
      this.small?.end(); this.cells?.end();
      this.small = this.target(n.x * 2, n.y * 3, true); this.cells = this.target(n.x, n.y, false);
      this.type(cw, ch);
    }
    const W = n.x * 2, H = n.y * 3;
    this.rect = [Math.round(W * area.x), Math.round(H * (1 - area.y - area.h)), Math.max(1, Math.round(W * area.w)), Math.max(1, Math.round(H * area.h))];
    // A change of size in mid-air has nowhere to land.
    if (this.next) { this.land(); this.after(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  private target(w: number, h: number, depth: boolean): Target {
    const { gl } = this, t = gl.createTexture()!, f = gl.createFramebuffer()!, k = depth ? gl.LINEAR : gl.NEAREST;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, k], [gl.TEXTURE_MAG_FILTER, k], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let r: WebGLRenderbuffer | null = null;
    if (depth) { r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, r); }
    return { t, f, w, h, end: () => { gl.deleteTexture(t); gl.deleteFramebuffer(f); if (r) gl.deleteRenderbuffer(r); } };
  }
  /** The characters in a row, and how much ink each has in each sixth of its square. */
  private type(cw: number, ch: number) {
    const { gl } = this, { c, x } = paper(cw * GLYPHS, ch);
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, ch); x.fillStyle = "#fff"; x.font = `600 ${ch * 0.8}px ${this.fonts.mono}`; x.textAlign = "center";
    for (let i = 0; i < GLYPHS; i++) x.fillText(String.fromCharCode(FIRST + i), (i + 0.5) * cw, ch * 0.76);
    const d = x.getImageData(0, 0, c.width, ch).data, v = new Float32Array(GLYPHS * 8), top = new Float32Array(6), put = (g: number, s: number) => (s < 4 ? g * 4 + s : GLYPHS * 4 + g * 4 + s - 4);
    for (let g = 0; g < GLYPHS; g++) for (let s = 0; s < 6; s++) {
      let a = 0, n = 0; const x0 = g * cw + ((s % 2) * cw) / 2, row = 2 - (s >> 1);
      for (let y = Math.floor((row * ch) / 3); y < ((row + 1) * ch) / 3; y++) for (let i = Math.floor(x0); i < x0 + cw / 2; i++) { a += d[(y * c.width + i) * 4]; n++; }
      v[put(g, s)] = a / n / 255; top[s] = Math.max(top[s], a / n / 255);
    }
    for (let g = 0; g < GLYPHS; g++) for (let s = 0; s < 6; s++) v[put(g, s)] /= top[s] || 1;
    if (this.atlas) gl.deleteTexture(this.atlas);
    this.atlas = this.tex(c); this.shape ??= gl.createTexture();
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, this.shape); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, GLYPHS, 2, 0, gl.RGBA, gl.FLOAT, v);
    for (const a of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, a, gl.NEAREST);
  }
  private tex(src: TexImageSource | Float32Array, w = 0, h = 0): WebGLTexture {
    const { gl } = this, t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    if (src instanceof Float32Array) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, w, h, 0, gl.RED, gl.FLOAT, src); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    for (const [a, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, a, v);
    return t;
  }

  /* ── the pictures ────────────────────────────────────────────────────── */

  /** Gets a picture ready before it is wanted. */
  ahead(p: Picture) { void this.make(p).catch(() => undefined); }
  private make(p: Picture): Promise<Ready> {
    const key = keyOf(p); let r = this.made.get(key);
    if (!r) { r = this.build(p, key); this.made.set(key, r); r.catch(() => this.made.delete(key)); }
    return r;
  }
  private prog(d: Drawn) { return (this.progs[d] ??= new Prog(this.gl, QUAD, source(d))); }
  private solid(c: HTMLCanvasElement, x: CanvasRenderingContext2D, wide: number) {
    const d = distances(x.getImageData(0, 0, c.width, c.height).data, c.width, c.height), s = (wide * 2) / c.width;
    return { t: this.tex(d.map((v) => v * s), c.width, c.height), z: (): [number, number] => [wide, (wide * c.height) / c.width] };
  }
  private async build(p: Picture, key: string): Promise<Ready> {
    const one = (): [number, number] => [1, 1];
    if (p.id === "head") { await this.marble(); return { key, id: p.id, z: one, own: false }; }
    if (p.id === "mark") {
      const { c, x } = paper(300, 300); x.setTransform(2.7, 0, 0, 2.7, 15, 15); x.fill(new Path2D(MARK_PATH), "evenodd");
      return { key, id: p.id, prog: this.prog("mark"), ...this.solid(c, x, 1), own: true };
    }
    if (p.id === "sign") {
      const { c, x } = paper(300, 300); x.setTransform(11, 0, 0, 11, 18, 18); x.lineWidth = 2.5; x.lineCap = x.lineJoin = "round"; x.stroke(new Path2D(SIGNS[p.text as Sign] ?? ""));
      return { key, id: p.id, prog: this.prog("word"), ...this.solid(c, x, 1), own: true };
    }
    if (p.id === "word" || p.id === "time") {
      const text = (p.text || "SAGE").slice(0, 16), h = 250, probe = paper(1, 1).x; probe.font = `700 210px ${this.fonts.sans}`;
      // A short word is set on a narrower sheet, so it stands bigger.
      const w = Math.round(Math.min(600, Math.max(360, probe.measureText(text).width * 1.06))), { c, x } = paper(w, h); let size = 210;
      const set = () => { x.font = `700 ${size}px ${this.fonts.sans}`; x.letterSpacing = `${-size * 0.03}px`; };
      set(); const m = x.measureText(text).width; if (m > w * 0.94) { size *= (w * 0.94) / m; set(); }
      x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, w / 2, h / 2 + size * 0.03);
      return { key, id: p.id, prog: this.prog("word"), ...this.solid(c, x, 1.2), own: true };
    }
    if (p.id === "horse") return { key, id: p.id, t: this.tex(await picture("/glyphs/horse.webp")), prog: this.prog("horse"), z: one, own: true };
    if (p.id === "photo") {
      const im = await picture(p.photo ?? ""), r = im.naturalWidth / im.naturalHeight;
      return { key, id: p.id, t: this.tex(im), prog: this.prog("photo"), z: (q) => (r > q ? [q * 0.9, (q * 0.9) / r] : [0.9 * r, 0.9]), own: true };
    }
    return { key, id: p.id, prog: this.prog(p.id), z: one, own: false };
  }
  private async marble() {
    if (this.head) return;
    const im = await picture("/glyphs/head.webp"), w = im.naturalWidth, h = im.naturalHeight, { x } = paper(w, h), { gl } = this;
    x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, w, h).data, l = new Float32Array(w * h); for (let i = 0; i < l.length; i++) l[i] = d[i * 4] / 255;
    const nx = 200, ny = 250, v = new Float32Array((nx + 1) * (ny + 1) * 2), ix = new Uint32Array(nx * ny * 6); let a = 0, b = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { v[a++] = i / nx; v[a++] = j / ny; }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = j * (nx + 1) + i; for (const o of [q, q + 1, q + nx + 1, q + 1, q + nx + 2, q + nx + 1]) ix[b++] = o; }
    const vb = gl.createBuffer()!, ib = gl.createBuffer()!;
    gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    this.head = { p: new Prog(gl, MARBLE, MARBLEF), z: this.tex(relief(l, w, h), w, h), i: this.tex(im), vb, ib, n: ix.length };
  }

  /* ── drawing ─────────────────────────────────────────────────────────── */

  private full() { const { gl } = this; gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  /** One picture into light and dark, and that into characters. Nothing at all gives the empty air. */
  private draw(r: Ready | null, t: number, air: boolean, touch = true) {
    const { gl, small, cells, n, cv, rect, box, pointer: m, ring } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.f); gl.viewport(0, 0, small.w, small.h); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    if (r) {
      gl.viewport(...rect);
      const w = ((rect[2] / 2) * cv.width) / n.x, h = ((rect[3] / 3) * cv.height) / n.y, mu = m.on ? this.ease.u : 0.5, mv = m.on ? 1 - this.ease.v : 0.55;
      if (r.id === "head" && this.head) {
        const { p, z, i, vb, ib, n: count } = this.head, mid = this.area.x + this.area.w / 2, ya = m.on ? (mu - mid) * 1.1 : 0.45 * Math.sin(t * 0.8);
        gl.enable(gl.DEPTH_TEST);
        p.use({ Z: z, I: i }).f("R", w, h).f("A", -ya * 0.9, (mv - 0.5) * 0.3).f("Sc", Math.min(1.12, (w / h) * 1.22)).f("G", 1.12);
        if (m.on) p.f("L", (mu - mid) * 3, (mv - 0.35) * 2, 0.72); else p.f("L", -1.1 + 0.7 * Math.sin(t * 0.8 + 0.8), 0.4, 0.72);
        gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
        gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, 0); gl.disable(gl.DEPTH_TEST);
      } else if (r.prog) { r.prog.use(r.t ? { A: r.t } : {}).f("R", w, h).f("M", mu, mv).f("Z", ...r.z(w / h)).f("T", t).f("Fr", Math.floor(t * 14)).f("Lv", this.level); this.full(); }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, cells.f); gl.viewport(0, 0, n.x, n.y);
    const c = this.progs.cell.use({ L: small.t, G: this.shape }), H = cv.height / box.dpr;
    c.f("N", n.x, n.y).f("Cs", cv.width / n.x / box.dpr, cv.height / n.y / box.dpr).f("T", this.t).f("Am", air ? 1 : 0).f("No", touch ? this.jolt : 0);
    if (touch) c.f("Pt", m.x, H - m.y).f("Ri", ring.x, H - ring.y, ring.r, ring.s); else c.f("Pt", -999, -999).f("Ri", 0, 0, 0, 0);
    this.full();
  }
  private show() { const { gl, cv, n } = this; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height); this.progs.show.use({ Ce: this.cells.t, At: this.atlas }).f("N", n.x, n.y).f("Bad", Math.min(1, this.jolt * 1.4)); this.full(); }
  private squares(): Square[] {
    const { gl, n } = this, d = new Uint8Array(n.x * n.y * 4), o: Square[] = [];
    gl.readPixels(0, 0, n.x, n.y, gl.RGBA, gl.UNSIGNED_BYTE, d);
    for (let i = 0; i < d.length; i += 4) if (d[i] > 0 && d[i + 1] > 70) { const x = (i / 4) % n.x, y = (i / 4 / n.x) | 0; o.push([x, y, d[i], d[i + 1] / 255, along(Math.min(511, x), Math.min(511, y * 2))]); }
    if (!o.length) o.push([n.x >> 1, n.y >> 1, 14, 0, 0]);
    return o.sort((a, b) => a[4] - b[4]);
  }
  private load(A: Square[], B: Square[]) {
    const { gl } = this, n = (this.flying = Math.max(A.length, B.length)), o = new Float32Array(n * 10);
    for (let j = 0; j < n; j++) { const a = A[Math.floor((j * A.length) / n)], b = B[Math.floor((j * B.length) / n)]; o.set([a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], Math.random(), Math.random()], j * 10); }
    gl.bindBuffer(gl.ARRAY_BUFFER, this.air); gl.bufferData(gl.ARRAY_BUFFER, o, gl.DYNAMIC_DRAW); this.k = 0;
  }
  /** The same characters, thrown out past the edges. */
  private out(from: Square[]): Square[] {
    const { n, area } = this, cx = (area.x + area.w / 2) * n.x, cy = (1 - area.y - area.h / 2) * n.y;
    return from.map(([x, y, g, , o]) => { const dx = x - cx + Math.random() - 0.5, dy = (y - cy + Math.random() - 0.5) * TALL, d = Math.hypot(dx, dy) || 1, far = Math.max(n.x, n.y * TALL) * (0.55 + Math.random() * 0.7); return [cx + (dx / d) * far, cy + ((dy / d) * far) / TALL, g, 0, o]; });
  }
  private fly() {
    const { gl, n } = this, p = this.progs.fly;
    this.show(); p.use({ At: this.atlas }).f("N", n.x, n.y).f("K", this.k).f("T", this.t).f("Near", ...this.near);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.disableVertexAttribArray(0); gl.bindBuffer(gl.ARRAY_BUFFER, this.air);
    const on = ([["a", 4, 0], ["b", 4, 16], ["s", 2, 32]] as const).map(([name, c, f]) => { const l = gl.getAttribLocation(p.p, name); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, c, gl.FLOAT, false, 40, f); gl.vertexAttribDivisor(l, 1); return l; });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.flying);
    for (const l of on) { gl.vertexAttribDivisor(l, 0); gl.disableVertexAttribArray(l); }
    gl.disable(gl.BLEND); gl.blendEquation(gl.FUNC_ADD);
  }

  /* ── what a page asks for ────────────────────────────────────────────── */

  /** Turn into this. From nothing, it gathers out of the air. `still` changes it over with no flight. */
  async to(p: Picture, { secs = 2, still = false }: { secs?: number; still?: boolean } = {}): Promise<boolean> {
    const mine = ++this.turn, key = keyOf(p);
    if ((this.next ?? this.now)?.key === key) { this.want = null; return true; }
    let r: Ready;
    try { r = await this.make(p); } catch { return false; }
    if (mine !== this.turn || this.lost || !this.box.w) return false;
    if (still) { this.now = r; this.next = null; this.at = 1.2; return true; }
    // One already in the air is hurried down first, not dropped.
    if (this.next) { this.want = { p, secs }; return true; }
    this.start(r, secs); return true;
  }
  private start(r: Ready, secs: number) {
    this.draw(r, 0, false, false); const B = this.squares();
    if (this.now) { this.draw(this.now, this.at, false, false); this.load(this.squares(), B); this.near = [1, 1]; } else { this.load(this.out(B), B); this.near = [9, 1]; }
    this.next = r; this.secs = secs;
  }
  private land() {
    const was = this.now; this.now = this.next; this.next = null; this.at = 0;
    // Yesterday's minute, and words that have gone, are not coming back.
    if (was && was.own && (was.id === "time" || was.id === "word" || was.id === "photo") && was.t && was.key !== this.now?.key) { this.gl.deleteTexture(was.t); this.made.delete(was.key); }
  }
  /** What was asked for while another was in the air. However that one came down, this one is next. */
  private after() { const w = this.want; this.want = null; if (w) void this.to(w.p, { secs: w.secs }); }
  /** Everything flies out past you, and that is the end of it. */
  burst(secs = 1.1) { if (this.lost || this.away) return; const r = this.now ?? this.next; if (!r) return; this.turn++; this.draw(r, this.at, false, false); const A = this.squares(); this.load(A, this.out(A)); this.near = [1, 12]; this.next = null; this.now = null; this.secs = secs; this.away = true; }
  /** A wave through the characters from a point, in CSS pixels. */
  wave(x: number, y: number, s = 1) { this.ring = { x, y, r: 0, s }; }

  /** Moves everything on by this many seconds and draws it. */
  tick(dt: number) {
    if (this.lost || !this.box.w) return;
    this.t += dt; const { ring, ease: e, pointer: m } = this;
    e.u += (m.u - e.u) * Math.min(1, dt * 6); e.v += (m.v - e.v) * Math.min(1, dt * 6);
    this.jolt *= Math.exp(-dt * 3.4); if (this.jolt < 0.01) this.jolt = 0;
    if (ring.s) { ring.r += dt * 620; ring.s *= Math.exp(-dt * 2.1); if (ring.s < 0.03) ring.s = 0; }
    if (this.next || this.away) {
      this.k += (dt / this.secs) * (this.want ? 2.6 : 1);
      if (this.k >= 1) { if (this.away) { this.k = 1; this.draw(null, 0, false); this.show(); return; } this.land(); this.after(); }
      else { this.draw(null, 0, !this.away); this.fly(); return; }
    }
    this.at += dt; this.draw(this.now, this.at, true); this.show();
  }
  /** One frame, for somebody who asked for nothing to move. */
  still() { if (this.lost || !this.box.w) return; this.pointer.on = false; this.pointer.x = -999; this.draw(this.now, this.at, false); this.show(); }
  end() { this.dead = true; this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
