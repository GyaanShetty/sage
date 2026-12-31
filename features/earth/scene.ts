import { inflate, MARK_PATH } from "./mark-shape";
import { axes, ground, seen, under, type Eye } from "./sun";

/**
 * The planet and the mark, on one canvas.
 *
 * Two small programs and no library: a ball needs one line of geometry, so it
 * is worked out for each dot of the screen instead of being built. The page
 * behind shows through wherever there is nothing.
 */

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }`;

const EARTH = `#version 300 es
precision highp float;
uniform vec2 uMid; uniform float uR, uPx, uLive, uGain, uSunny;
uniform vec3 uRight, uUp, uOut, uSun;
uniform sampler2D uDay, uNight, uNow;
out vec4 o;
const float PI = 3.14159265;

vec3 shade(sampler2D s, vec2 uv, vec2 dx, vec2 dy) { return textureGrad(s, uv, dx, dy).rgb; }

void main() {
  vec2 p = (gl_FragCoord.xy - uMid) / uR;
  float r = length(p), edge = uPx / uR;
  vec2 dir = r > 1e-4 ? p / r : vec2(0., 1.);
  // How much of this bit of the edge the sun reaches, and how low it is there.
  float side = dot(dir, uSun.xy), face = side + uSun.z * .12;
  float lit = smoothstep(-.34, .5, face);
  float low = exp(-pow((side) / .42, 2.)) ;
  vec3 air = mix(vec3(.46, .60, .74), vec3(1., .70, .42), clamp(low * 1.1 + smoothstep(.2, -1., uSun.z) * .55, 0., 1.));

  vec4 col = vec4(0.);
  if (r < 1. + edge) {
    float z = sqrt(max(0., 1. - r * r));
    vec3 n = vec3(p, z), g = normalize(uRight * n.x + uUp * n.y + uOut * n.z);
    vec2 uv = vec2(atan(-g.z, g.x) / (2. * PI) + .5, .5 - asin(clamp(g.y, -1., 1.)) / PI);
    vec2 dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + .5); dy.x -= floor(dy.x + .5);
    // Straight on to the edge the ground is squeezed flat: a smear is worse than grain there.
    dx *= .55; dy *= .55;
    vec3 base = shade(uDay, uv, dx, dy), now = shade(uNow, uv, dx, dy);
    float has = smoothstep(.012, .05, max(now.r, max(now.g, now.b))) * uLive;
    vec3 day = mix(base * 1.12, now, has);
    float grey = dot(day, vec3(.3, .59, .11));
    float cloud = smoothstep(.42, .85, grey) * smoothstep(.22, .04, max(day.r, max(day.g, day.b)) - min(day.r, min(day.g, day.b)));
    float up = dot(n, uSun), sunlit = smoothstep(-.06, .34, up);
    day = mix(vec3(grey), day, .74);
    vec3 warm = mix(vec3(1., .62, .36), vec3(1.), smoothstep(-.02, .36, up));
    vec3 c = pow(day, vec3(1.12)) * (.03 + 1.12 * sunlit * (.32 + .68 * max(up, 0.))) * warm;
    // The sun on open water.
    float sea = smoothstep(.02, .10, day.b - day.r) * (1. - cloud);
    c += vec3(1., .86, .68) * pow(max(dot(reflect(-uSun, n), vec3(0., 0., 1.)), 0.), 26.) * sea * .5 * sunlit;
    // Lamps, where it is dark, dimmed by whatever is over them.
    float lamp = shade(uNight, uv, dx, dy).r;
    float dark = smoothstep(.10, -.14, up);
    c += (vec3(1., .70, .38) * pow(lamp, 1.3) * 1.75 + vec3(1., .90, .76) * pow(lamp, 4.) * 1.1) * dark * (1. - .62 * cloud);
    // Moonlight, near enough: with none the night side is a hole in the page.
    c += vec3(.062, .072, .092) * (.35 + grey * 2.6) * dark * (.35 + .65 * z);
    float rim = pow(1. - z, 3.2);
    c = mix(c, c * .6 + air * .95, rim * lit * .92);
    // The thin glow the air has all night.
    c += vec3(.34, .37, .36) * pow(1. - z, 6.) * .55;
    col = vec4(c, 1.) * smoothstep(1. + edge, 1. - edge, r);
  }
  // The air past the edge, and the sun coming through it.
  float out_ = max(r - 1., 0.);
  float halo = (exp(-out_ * 46.) * .82 + exp(-out_ * 9.) * .16) * lit * step(1. - edge, r);
  float rise = smoothstep(.30, -.02, uSun.z) * smoothstep(-.62, -.10, uSun.z);
  float at = acos(clamp(dot(dir, normalize(uSun.xy + 1e-5)), -1., 1.));
  float burst = rise * uSunny * (exp(-at * at * 46.) * exp(-abs(r - 1.) * 15.) * 1.5 + exp(-at * at * 7.) * exp(-abs(r - 1.) * 34.));
  vec3 glow = air * halo + vec3(.40, .44, .42) * exp(-out_ * 90.) * .5 * step(1. - edge, r) * (1. - lit) + vec3(1., .80, .56) * burst;
  col.rgb = (col.rgb + glow * (1. - col.a * step(r, 1.))) * uGain;
  if (r < 1.) col.rgb += vec3(1., .80, .56) * burst * .8 * uGain;
  col.a = clamp(max(col.a, max(glow.r, max(glow.g, glow.b))), 0., 1.) * uGain;
  // A little grain, or the long fades show as steps.
  float k = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - .5;
  col.rgb += k / 170. * col.a;
  o = vec4(min(col.rgb, vec3(1.)), col.a);
}`;

const METAL = `#version 300 es
precision highp float;
uniform vec2 uMid, uTilt; uniform float uR, uT, uForm, uHeat, uBad, uGain;
uniform sampler2D uH;
out vec4 o;
uniform sampler2D uA;
float hgt(vec2 q) { return textureLod(uH, q, 0.).r; }

/** The room it stands in: black floor, a low warm line where the sun is coming up, grey above it. */
vec3 room(vec3 r) {
  float y = r.y + .10 * sin(r.x * 2.6 + uT * .55) + .05 * sin(r.x * 6.1 - uT * .8 + r.z * 2.);
  vec3 c = mix(vec3(.26, .265, .28), vec3(.045), smoothstep(-1., -.42, y));
  c = mix(c, vec3(.95, .93, .90), smoothstep(-.02, .10, y) * smoothstep(.62, .12, y));
  c = mix(c, vec3(.20, .205, .215), smoothstep(.34, .72, y));
  c += vec3(1.) * smoothstep(.80, .93, y) * .75;
  c += vec3(1., .60, .28) * exp(-pow((y + .02) / .055, 2.)) * (.55 + uHeat);
  float bar = smoothstep(.10, .0, abs(fract(r.x * .9 + .15 * uT * .4 + .2) - .5) - .06);
  c *= 1. - .55 * bar * smoothstep(.0, .3, y);
  return c;
}
void main() {
  vec2 q = (gl_FragCoord.xy - uMid) / uR;
  if (max(abs(q.x), abs(q.y)) > 1.12) { o = vec4(0.); return; }
  // Coming together: every drop starts out of place and falls in.
  float loose = 1. - uForm;
  vec2 w = q + loose * .34 * vec2(sin(q.y * 7. + uT * 2.2) + .5 * sin(q.y * 17. - uT), cos(q.x * 6. - uT * 1.9) + .5 * cos(q.x * 15. + uT * 1.3));
  w += .0045 * vec2(sin(w.y * 9. + uT * 1.3), cos(w.x * 8. - uT * 1.1));
  vec2 uv = vec2(w.x, -w.y) * .5 / 1.12 + .5;
  float h = hgt(uv), e = 1. / 256.;
  float cut = mix(.55, .10, uForm), aa = max(fwidth(h) * .9, .012);
  // The outline itself comes from the drawing, which is sharper than the balloon.
  float a = mix(smoothstep(cut - aa, cut + aa, h), texture(uA, uv).r, smoothstep(.86, 1., uForm));
  if (a <= .001) { o = vec4(0.); return; }
  vec2 g = vec2(hgt(uv + vec2(e, 0.)) - hgt(uv - vec2(e, 0.)), hgt(uv + vec2(0., e)) - hgt(uv - vec2(0., e)));
  g += .5 * vec2(hgt(uv + vec2(2.5 * e, 0.)) - hgt(uv - vec2(2.5 * e, 0.)), hgt(uv + vec2(0., 2.5 * e)) - hgt(uv - vec2(0., 2.5 * e)));
  vec3 n = normalize(vec3(-g.x * 3.1, g.y * 3.1, .52));
  n = normalize(n + vec3(uTilt * .42, 0.));
  vec3 r = reflect(vec3(q * -.18, -1.), n);
  vec3 c = room(normalize(r));
  float f = pow(1. - max(n.z, 0.), 3.);
  c = mix(c, vec3(.92), f * .22);
  c = mix(c, vec3(.9, .16, .15) * (.25 + dot(c, vec3(.4))), uBad * .8);
  c += .055;
  c = c / (1. + c * .10);
  o = vec4(c, 1.) * a * uGain * smoothstep(0., .25, uForm);
}`;

export interface Look {
  /** The planet's middle and size, in CSS pixels from the top left. */
  x: number; y: number; r: number; eye: Eye; at: Date;
  /** Moves the sun off its real place, for an entrance. Nought is the truth. */
  sun?: readonly [number, number, number] | null;
  /** 0 is not there at all. */
  gain?: number; sunny?: number;
}
export interface Metal { x: number; y: number; r: number; t: number; form?: number; tilt?: [number, number]; heat?: number; bad?: number; gain?: number }

const N = 256;
let balloon: Float32Array | null = null;
function drawn(n: number) {
  const c = document.createElement("canvas"); c.width = c.height = n;
  const x = c.getContext("2d", { willReadFrequently: true })!, k = n / 112;
  x.fillStyle = "#fff"; x.setTransform(k, 0, 0, k, 6 * k, 6 * k); x.fill(new Path2D(MARK_PATH), "evenodd");
  return { c, x };
}
function markHeight(): Float32Array {
  if (balloon) return balloon;
  const { x } = drawn(N), px = x.getImageData(0, 0, N, N).data, inside = new Uint8Array(N * N);
  for (let i = 0; i < inside.length; i++) inside[i] = px[i * 4 + 3] > 40 ? 1 : 0;
  return (balloon = inflate(inside, N));
}

const picture = async (from: string | Blob): Promise<HTMLImageElement> => {
  const im = new Image(), src = typeof from === "string" ? from : URL.createObjectURL(from);
  try { im.src = src; await im.decode(); if (im.naturalWidth < 512) throw new Error("not a map"); return im; } finally { if (typeof from !== "string") URL.revokeObjectURL(src); }
};

export class Scene {
  private gl: WebGL2RenderingContext;
  private earth?: Prog; private metal?: Prog;
  private tex: Record<"day" | "night" | "now", WebGLTexture>;
  private high?: WebGLTexture; private line?: WebGLTexture;
  private has = { day: false, now: false };
  private live = 0;
  lost = false;

  /** Null when this browser has no WebGL 2: the page shows a photograph instead. */
  static on(cv: HTMLCanvasElement): Scene | null {
    try {
      const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" });
      return gl ? new Scene(cv, gl) : null;
    } catch { return null; }
  }
  private constructor(readonly cv: HTMLCanvasElement, gl: WebGL2RenderingContext) {
    this.gl = gl;
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const blank = () => { const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255])); return t; };
    this.tex = { day: blank(), night: blank(), now: blank() };
    cv.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.lost = true; });
  }

  /** The ground by day, by night, and as a satellite last saw it. Each shows when it lands. */
  async load(which: "day" | "night" | "now", from: string | Blob): Promise<boolean> {
    try {
      const im = await picture(from);
      const { gl } = this;
      if (this.lost || gl.isContextLost()) return false;
      {
        gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.tex[which]);
        gl.texImage2D(gl.TEXTURE_2D, 0, which === "night" ? gl.R8 : gl.RGB8, which === "night" ? gl.RED : gl.RGB, gl.UNSIGNED_BYTE, im);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const any = gl.getExtension("EXT_texture_filter_anisotropic");
        if (any) gl.texParameterf(gl.TEXTURE_2D, any.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        if (which !== "night") this.has[which] = true;
        this.fresh = true;
      }
      return true;
    } catch { return false; }
  }
  /** Something landed since this was last asked. */
  private fresh = false;
  changed() { const f = this.fresh || this.live % 1 > 0; this.fresh = false; return f; }
  get ready() { return this.has.day || this.has.now; }

  size(w: number, h: number, dpr: number) {
    const W = Math.round(w * dpr), H = Math.round(h * dpr);
    if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; }
    this.gl.viewport(0, 0, W, H);
  }
  clear() { this.gl.clearColor(0, 0, 0, 0); this.gl.clear(this.gl.COLOR_BUFFER_BIT); }

  planet(l: Look, dpr: number, dt = 1) {
    const { gl } = this, p = (this.earth ??= new Prog(gl, EARTH)), a = axes(l.eye), u = under(l.at);
    const s = l.sun ?? seen(a, ground(u.lat, u.lon));
    if (this.has.now) this.live = Math.min(1, this.live + dt * 1.2);
    p.use();
    gl.uniform2f(p.at("uMid"), l.x * dpr, this.cv.height - l.y * dpr); gl.uniform1f(p.at("uR"), l.r * dpr); gl.uniform1f(p.at("uPx"), 1);
    gl.uniform1f(p.at("uLive"), this.live); gl.uniform1f(p.at("uGain"), l.gain ?? 1); gl.uniform1f(p.at("uSunny"), l.sunny ?? 1);
    gl.uniform3f(p.at("uRight"), ...a.right); gl.uniform3f(p.at("uUp"), ...a.up); gl.uniform3f(p.at("uOut"), ...a.out); gl.uniform3f(p.at("uSun"), ...(s as [number, number, number]));
    (["day", "night", "now"] as const).forEach((k, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[k]); gl.uniform1i(p.at(k === "day" ? "uDay" : k === "night" ? "uNight" : "uNow"), i); });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  mark(m: Metal, dpr: number) {
    const { gl } = this, p = (this.metal ??= new Prog(gl, METAL));
    if (!this.high) {
      this.high = gl.createTexture()!; gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.high);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, N, N, 0, gl.RED, gl.FLOAT, markHeight());
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    }
    if (!this.line) {
      this.line = gl.createTexture()!; gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.line);
      const { c, x } = drawn(1024); x.globalCompositeOperation = "destination-over"; x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, 1024, 1024);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    }
    p.use(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.line); gl.uniform1i(p.at("uA"), 4);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, this.high); gl.uniform1i(p.at("uH"), 3);
    gl.uniform2f(p.at("uMid"), m.x * dpr, this.cv.height - m.y * dpr); gl.uniform1f(p.at("uR"), m.r * dpr); gl.uniform1f(p.at("uT"), m.t);
    gl.uniform1f(p.at("uForm"), m.form ?? 1); gl.uniform2f(p.at("uTilt"), ...(m.tilt ?? [0, 0])); gl.uniform1f(p.at("uHeat"), m.heat ?? 0);
    gl.uniform1f(p.at("uBad"), m.bad ?? 0); gl.uniform1f(p.at("uGain"), m.gain ?? 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  end() { this.lost = true; this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}

class Prog {
  private p: WebGLProgram; private where = new Map<string, WebGLUniformLocation | null>();
  constructor(private gl: WebGL2RenderingContext, frag: string) {
    const p = (this.p = gl.createProgram()!);
    for (const [kind, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) { const s = gl.createShader(kind)!; gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? "shader"); }
    gl.bindAttribLocation(p, 0, "p"); gl.linkProgram(p);
  }
  use() { this.gl.useProgram(this.p); }
  at(n: string) { if (!this.where.has(n)) this.where.set(n, this.gl.getUniformLocation(this.p, n)); return this.where.get(n)!; }
}
