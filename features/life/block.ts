import {
  ACESFilmicToneMapping, Color, DirectionalLight, InstancedMesh, Mesh, MeshStandardMaterial, Object3D, PCFSoftShadowMap, PerspectiveCamera, PMREMGenerator, Raycaster, Scene, Vector2, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * The block: seven rows of bars that a year, a week and a day all share.
 *
 * Nothing is drawn while nothing is moving. A frame is asked for when the
 * numbers, the size or the angle change, and the last one stands until then.
 */

const ROWS = 7, COLS = 52, W = 14, D = 6.2, TALL = 1.75;
export type Cell = [row: number, col: number];
export interface Shape {
  /** How many columns this view has. */
  n: number;
  /** [row][col], 0 to 1. Null is nothing recorded. */
  values: (number | null)[][];
  /** The column that is now, or -1. */
  now: number;
  /** Under a third is worth seeing. Not true of minutes in an hour. */
  judge: boolean;
  row: number | null; cell: Cell | null;
}
export interface Block { set(s: Shape): void; turn(by: number): void; dispose(): void }

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const zAt = (r: number) => (r - (ROWS - 1) / 2) * (D / ROWS);

/** Three reads commas and hexes. A stylesheet may hold either kind of rgb. */
function shade(css: CSSStyleDeclaration, name: string): Color {
  const v = css.getPropertyValue(name).trim(), rgb = v.match(/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/);
  return new Color(rgb ? `rgb(${rgb[1]},${rgb[2]},${rgb[3]})` : v || "#888888");
}

export function createBlock(stage: HTMLElement, rows: HTMLElement[], cols: HTMLElement[], on: {
  hover(cell: Cell | null, x: number, y: number): void; pick(cell: Cell | null, twice: boolean): void;
}): Block {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = new WebGLRenderer({ antialias: true, alpha: true });
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.shadowMap.enabled = true; gl.shadowMap.type = PCFSoftShadowMap; gl.toneMapping = ACESFilmicToneMapping;
  const canvas = gl.domElement;
  canvas.setAttribute("aria-hidden", "true");
  stage.prepend(canvas);

  const scene = new Scene(), cam = new PerspectiveCamera(24, 1, 1, 120);
  const pmrem = new PMREMGenerator(gl), room = new RoomEnvironment(), env = pmrem.fromScene(room, 0.04);
  scene.environment = env.texture; scene.environmentIntensity = 0.42;
  const sun = new DirectionalLight("#ffffff", 2.6);
  sun.position.set(-6, 11, 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8 });
  sun.shadow.radius = 5; sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const tray = new Mesh(new RoundedBoxGeometry(W + 0.5, 0.24, D + 0.4, 3, 0.06), new MeshStandardMaterial({ color: "#1b1d1f", roughness: 0.85 }));
  tray.position.y = -0.13; tray.receiveShadow = true;
  const bars = new InstancedMesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.035).translate(0, 0.5, 0), new MeshStandardMaterial({ roughness: 0.62 }), ROWS * COLS);
  bars.castShadow = bars.receiveShadow = true; bars.frustumCulled = false;
  scene.add(tray, bars);

  const make = () => ({ x: 0, w: 0.2, h: 0.001, c: new Color("#777777") });
  const is = Array.from({ length: ROWS * COLS }, make), to = Array.from({ length: ROWS * COLS }, make);
  const dummy = new Object3D(), v = new Vector3();
  let shape: Shape | null = null, small: boolean | null = null, yaw = -0.36, pitch = 0.66, far = 25, frame = 0, until = 0, last = 0, fresh = true, gone = false;

  /** Keep drawing for this long. Nought is one frame. */
  const wake = (ms = 0) => {
    until = Math.max(until, performance.now() + (calm ? 0 : ms));
    if (!frame && !gone) { last = performance.now(); frame = requestAnimationFrame(draw); }
  };

  function place(e: HTMLElement, x: number, y: number, z: number, ax: number) {
    v.set(x, y, z).project(cam);
    e.style.transform = `translate(${(((v.x + 1) / 2) * stage.clientWidth).toFixed(1)}px,${(((1 - v.y) / 2) * stage.clientHeight).toFixed(1)}px) translate(${ax}%,-50%)`;
  }

  function draw() {
    frame = 0;
    // By the clock and not by the frame, so a slow machine arrives just as soon.
    const t = performance.now(), dt = t - last; last = t;
    if (gone || !shape) return;
    const k = calm || fresh || t >= until ? 1 : 1 - Math.exp(-dt / 110);
    fresh = false;
    for (let j = 0; j < is.length; j++) {
      const s = is[j], g = to[j];
      s.x += (g.x - s.x) * k; s.w += (g.w - s.w) * k; s.h += (g.h - s.h) * k; s.c.lerp(g.c, k);
      dummy.position.set(s.x, 0, zAt(Math.floor(j / COLS))); dummy.scale.set(s.w, s.h, (D / ROWS) * 0.8); dummy.updateMatrix();
      bars.setMatrixAt(j, dummy.matrix); bars.setColorAt(j, s.c);
    }
    bars.instanceMatrix.needsUpdate = true;
    if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
    // Kept from the last shape otherwise, and then a click lands on where a bar used to be.
    bars.boundingSphere = null;
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * far, Math.sin(pitch) * far, Math.cos(yaw) * Math.cos(pitch) * far);
    cam.lookAt(0, 0.15, 0.1); cam.updateMatrixWorld();
    gl.render(scene, cam);
    const side = yaw > 0 ? 1 : -1, step = W / shape.n;
    rows.forEach((e, r) => place(e, side * (W / 2 + 0.45), 0.05, zAt(r), side > 0 ? 0 : -100));
    cols.forEach((e, i) => { if (i < shape!.n && e.textContent) place(e, (i + 0.5) * step - W / 2, -0.1, D / 2 + 0.55, -50); });
    if (t < until) frame = requestAnimationFrame(draw);
  }

  function size() {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    gl.setSize(w, h);
    cam.aspect = w / h;
    const narrow = w < 560;
    if (narrow !== small) { small = narrow; pitch = narrow ? 1.02 : 0.66; yaw = narrow ? -0.2 : -0.36; }
    far = Math.max(25, (narrow ? 50 : 42.5) / cam.aspect);
    // Off centre, so the names at the side have somewhere to stand.
    cam.setViewOffset(w, h, -w * (narrow ? 0.07 : 0.04), -h * (narrow ? 0.02 : 0.03), w, h);
    wake();
  }
  const watch = new ResizeObserver(size);
  watch.observe(stage);

  const ray = new Raycaster(), spot = new Vector2();
  function at(e: PointerEvent | MouseEvent): Cell | null {
    const b = canvas.getBoundingClientRect();
    spot.set(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2);
    ray.setFromCamera(spot, cam);
    const id = ray.intersectObject(bars)[0]?.instanceId;
    if (id === undefined || !shape) return null;
    const col = id % COLS;
    return col < shape.n ? [Math.floor(id / COLS), col] : null;
  }

  let from: [number, number] | null = null, moved = 0;
  const down = (e: PointerEvent) => { from = [e.clientX, e.clientY]; moved = 0; canvas.setPointerCapture(e.pointerId); };
  const move = (e: PointerEvent) => {
    if (from) {
      const dx = e.clientX - from[0], dy = e.clientY - from[1];
      moved += Math.abs(dx) + Math.abs(dy);
      yaw = clamp(yaw - dx * 0.005, -1.1, 1.1);
      // Up and down belongs to the page on a phone.
      if (e.pointerType !== "touch") pitch = clamp(pitch + dy * 0.004, 0.2, 1.35);
      from = [e.clientX, e.clientY]; wake();
    }
    const hit = e.pointerType === "touch" ? null : at(e), b = stage.getBoundingClientRect();
    on.hover(hit, e.clientX - b.left, e.clientY - b.top);
    canvas.style.cursor = from && moved > 5 ? "grabbing" : hit ? "pointer" : "grab";
  };
  const up = (e: PointerEvent) => { if (from && moved < 6) on.pick(at(e), false); from = null; };
  const cancel = () => { from = null; };
  const leave = () => on.hover(null, 0, 0);
  const twice = (e: MouseEvent) => { const c = at(e); if (c) on.pick(c, true); };
  canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", cancel); canvas.addEventListener("pointerleave", leave); canvas.addEventListener("dblclick", twice);

  return {
    set(s) {
      shape = s;
      const css = getComputedStyle(stage), c = Object.fromEntries(["bar", "now", "low", "none", "ahead", "off", "sel"].map((n) => [n, shade(css, `--bar-${n}`)]));
      const step = W / s.n;
      for (let r = 0; r < ROWS; r++) for (let i = 0; i < COLS; i++) {
        const g = to[r * COLS + i], shown = i < s.n, val = shown ? s.values[r][i] : null, on = s.cell?.[0] === r && s.cell[1] === i;
        g.x = shown ? (i + 0.5) * step - W / 2 : W / 2;
        g.w = shown ? Math.min(step * 0.84, 1.45) : 0.01;
        g.h = !shown ? 0.001 : val === null ? 0.03 : Math.max(0.06, val * TALL);
        g.c.copy(on ? c.sel : s.row !== null && s.row !== r ? c.off : val === null ? c.none : !s.judge && s.now >= 0 && i > s.now ? c.ahead : i === s.now ? c.now : s.judge && val < 1 / 3 ? c.low : c.bar);
      }
      wake(900);
    },
    turn(by) { yaw = clamp(yaw + by, -1.1, 1.1); wake(); },
    dispose() {
      gone = true; cancelAnimationFrame(frame); watch.disconnect();
      canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", cancel); canvas.removeEventListener("pointerleave", leave); canvas.removeEventListener("dblclick", twice);
      for (const m of [tray, bars]) { m.geometry.dispose(); m.material.dispose(); }
      bars.dispose(); env.dispose(); pmrem.dispose(); room.dispose(); sun.shadow.map?.dispose();
      gl.dispose(); gl.forceContextLoss(); canvas.remove();
    },
  };
}
