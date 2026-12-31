"use client";

import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { BONES, Press, type Hand } from "@/features/gestures/read";
import { FINE, Pen, spotAt, WIDE, type Sheet, type Spot } from "./pen";
import { handAway, layout, onScreen, PANELS, tidyPlaces, type PanelId, type Place } from "./view";

/**
 * The room: panels hung round whoever is looking, at the size they would be.
 *
 * It is drawn see-through over the camera's picture. A hand, the mouse, a
 * finger on the glass and a headset's own pointers all come in the same way,
 * as a line from somewhere going somewhere and whether it is pressing.
 */
export const FOV = 50;
const UNIT = 0.56 / WIDE, KEEP = "sage-space", FINGER = 0.0105;
const UP = new THREE.Vector3(0, 1, 0), ZERO = new THREE.Vector3();
interface Panel { id: PanelId; mesh: THREE.Mesh; size: number; sheet?: Sheet; cv?: HTMLCanvasElement; tex?: THREE.CanvasTexture; spots: Spot[]; hot: string | null; tall: number }
interface Pointer { press: Press; ray: THREE.Ray; down: boolean; on: Panel | null; spot: string | null; dist: number; off: THREE.Vector3; away: number; reach: number; line: number[] | null; mark: THREE.Mesh; seen: number; flat: { x: number; y: number } }

export class Room {
  readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.02, 40);
  private gl: THREE.WebGLRenderer; private panels = new Map<PanelId, Panel>(); private pointers = new Map<string, Pointer>(); private drawing: Line2[] = []; private wet = new Map<string, Line2>();
  private hide: THREE.InstancedMesh; private ink = new LineMaterial({ color: 0xffffff, linewidth: 0.007, worldUnits: true }); private box = { w: 1, h: 1 }; private hit = new THREE.Raycaster(); private pinch: { gap: number; size: number; id: PanelId } | null = null;
  private yaw = 0; private font: string; private dead = false; private until = 0; private spin = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 0.004; private tilt: THREE.Quaternion | null = null; private tiltFrom: number | null = null; private xr: XRSession | null = null;
  draw = false; places: Partial<Record<PanelId, Place>>;

  constructor(private canvas: HTMLCanvasElement, private moved: () => void) {
    this.gl = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: false });
    this.gl.setPixelRatio(Math.min(2, devicePixelRatio)); this.gl.xr.enabled = true;
    this.font = getComputedStyle(document.body).fontFamily || "sans-serif";
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0x222222, 2.2)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(-1, 1.2, 1.5); this.scene.add(sun);
    // Nothing is painted where the hand is, only its depth. The panel behind is then left out there, and the real hand shows through in front of it.
    this.hide = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ colorWrite: false }), 320); this.hide.count = 0; this.hide.frustumCulled = false; this.hide.renderOrder = -1; this.scene.add(this.hide);
    let kept: unknown = null; try { kept = JSON.parse(localStorage.getItem(KEEP) ?? "null"); } catch { /* start tidy */ }
    this.places = tidyPlaces(kept);
    this.gl.setAnimationLoop(() => this.tick());
    for (const i of [0, 1]) {
      const c = this.gl.xr.getController(i); this.scene.add(c);
      c.addEventListener("connected", () => { c.userData.on = true; }); c.addEventListener("disconnected", () => { c.userData.on = false; this.point(`xr${i}`, null, false); });
      c.addEventListener("selectstart", () => { c.userData.down = true; }); 
      // A finger on a phone is gone the moment it lifts, before the next frame could see it lift.
      c.addEventListener("selectend", () => { c.userData.down = false; const q = this.pointers.get(`xr${i}`); if (q?.press.down) this.point(`xr${i}`, { ray: q.ray.clone(), flat: q.flat, away: 1 }, false); });
    }
  }

  size(w: number, h: number) { if (this.gl.xr.isPresenting || !w || !h) return; const was = this.wide; this.box = { w, h }; this.gl.setSize(w, h, false); this.wake(); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); if (was !== this.wide) this.settle(); }
  get wide() { return this.box.w > this.box.h * 1.1; }

  /* ── what hangs in it ── */
  show(ids: PanelId[]) {
    this.wake();
    for (const [id, p] of this.panels) if (!ids.includes(id)) { this.scene.remove(p.mesh); this.free(p); this.panels.delete(id); for (const q of this.pointers.values()) if (q.on === p) q.on = null; }
    for (const id of ids) if (!this.panels.has(id)) {
      const mesh = id === "globe" ? new THREE.Mesh(new THREE.SphereGeometry(0.2, 64, 48), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.85 })) : new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, side: THREE.DoubleSide }));
      if (id === "globe") mesh.rotation.set(0.3, -2.93, 0); // India first
      const p: Panel = { id, mesh, size: 1, spots: [], hot: null, tall: 400 }; mesh.userData.id = id; this.panels.set(id, p); this.scene.add(mesh); this.put(p);
      if (id === "globe") void globe().then((map) => { const m = mesh.material as THREE.MeshStandardMaterial; m.map = map; m.color.set(0xffffff); m.needsUpdate = true; this.wake(); }, () => {});
    }
  }
  private free(p: Panel) { p.tex?.dispose(); p.mesh.geometry.dispose(); (p.mesh.material as THREE.Material).dispose(); }
  sheet(id: PanelId, s: Sheet) { const p = this.panels.get(id); if (!p) return; p.sheet = s; p.tall = s.tall; this.paint(p); }
  private paint(p: Panel) {
    if (!p.sheet) return;
    this.wake();
    const h = p.tall * FINE; if (!p.cv || p.cv.height !== h) { p.tex?.dispose(); p.cv = document.createElement("canvas"); p.cv.width = WIDE * FINE; p.cv.height = h; p.tex = new THREE.CanvasTexture(p.cv); p.tex.colorSpace = THREE.SRGBColorSpace; p.tex.anisotropy = 8; const m = p.mesh.material as THREE.MeshBasicMaterial; m.map = p.tex; m.needsUpdate = true; }
    const pen = new Pen(p.cv.getContext("2d")!, this.font, p.tall, p.hot); pen.begin(); p.sheet.draw(pen); p.spots = pen.spots; p.tex!.needsUpdate = true; this.scale(p);
  }
  private scale(p: Panel) { if (p.id === "globe") p.mesh.scale.setScalar(p.size); else p.mesh.scale.set(WIDE * UNIT * p.size, p.tall * UNIT * p.size, 1); }
  private put(p: Panel) {
    const at = this.places[p.id] ?? layout(this.wide)[p.id], a = (at.turn * Math.PI) / 180;
    p.size = at.size; p.mesh.position.set(Math.sin(a) * at.away, at.up, -Math.cos(a) * at.away); this.face(p); this.scale(p);
  }
  /** Turned to whoever is looking. On a wide screen the ones just to the side turn only part of the way, which is easier to read. */
  private face(p: Panel) {
    if (p.id === "globe") return;
    p.mesh.lookAt(ZERO); if (!this.wide || this.gl.xr.isPresenting) return;
    const v = p.mesh.position, a = Math.atan2(v.x, -v.z); p.mesh.rotation.set(0, -a * Math.min(1, 0.35 + Math.abs(a) * 0.7), 0);
  }
  private settle() { this.wake(); for (const p of this.panels.values()) this.put(p); }
  private keep(p: Panel) { const v = p.mesh.position; this.places[p.id] = { turn: (Math.atan2(v.x, -v.z) * 180) / Math.PI, up: v.y, away: Math.hypot(v.x, v.z), size: p.size }; try { localStorage.setItem(KEEP, JSON.stringify(this.places)); } catch { /* it lasts until the page goes */ } }
  tidy() { this.places = {}; try { localStorage.removeItem(KEEP); } catch { /* nothing kept */ } this.yaw = 0; this.tiltFrom = null; this.settle(); }
  turn(by: number) { this.yaw += by; this.wake(); }

  /* ── who is pointing ── */
  private pointer(id: string): Pointer {
    let p = this.pointers.get(id);
    if (!p) { const mark = new THREE.Mesh(new THREE.RingGeometry(0.62, 1, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthTest: false })); mark.renderOrder = 10; mark.visible = false; this.scene.add(mark); p = { press: new Press(0.05), ray: new THREE.Ray(), down: false, on: null, spot: null, dist: 1.25, off: new THREE.Vector3(), away: 1, reach: 1, line: null, mark, seen: 0, flat: { x: 0, y: 0 } }; this.pointers.set(id, p); }
    return p;
  }
  /** Where a place on the screen, -1..1, looks to. */
  private through(x: number, y: number) { this.camera.updateMatrixWorld(); this.hit.setFromCamera(new THREE.Vector2(x, y), this.camera); return this.hit.ray.clone(); }
  /** The mouse, or a finger on the glass. */
  touch(id: string, x: number, y: number, down: boolean) { this.point(id, { ray: this.through(x, y), flat: { x, y }, away: 1 }, down); }
  /** True when that place has something in it to take hold of. */
  over(x: number, y: number) { return !!this.find(this.through(x, y)); }
  private find(ray: THREE.Ray) {
    this.hit.ray.copy(ray); this.hit.near = 0; this.hit.far = 20;
    const h = this.hit.intersectObjects([...this.panels.values()].map((p) => p.mesh), false)[0]; if (!h) return null;
    const p = this.panels.get(h.object.userData.id as PanelId)!;
    return { p, at: h.point, dist: h.distance, spot: h.uv && p.id !== "globe" ? spotAt(p.spots, h.uv.x * WIDE, (1 - h.uv.y) * p.tall) : null };
  }

  point(id: string, to: { ray: THREE.Ray; flat: { x: number; y: number }; away: number } | null, down: boolean) {
    const q = this.pointer(id), now = performance.now(); this.wake();
    if (!to) { const m = q.press.step(null, false, now); if (m.did === "drop") this.let(id, q); q.on = null; q.down = false; q.mark.visible = false; this.heat(); return; }
    q.ray.copy(to.ray); q.seen = now;
    // Angles rather than pixels, so it is the same in a headset as on a screen.
    const was = q.flat, xr = id.startsWith("xr"), dir = q.ray.direction, here = xr ? { x: Math.atan2(dir.x, -dir.z) * 2, y: dir.y * 2 } : to.flat; q.flat = here;
    const wasDown = q.press.down, m = q.press.step(here, down, now);
    if (m.did === "down") {
      const aim = xr ? q.ray : this.through(m.from.x, m.from.y), f = this.find(aim);
      q.line = null; q.away = to.away; q.reach = 1; q.on = null; q.spot = null;
      if (this.draw && !f?.spot) q.line = [];
      else if (f) { q.on = f.p; q.spot = f.spot; q.dist = f.dist; q.off.copy(f.p.mesh.position).sub(q.ray.at(f.dist, new THREE.Vector3())); }
    } else if (down && q.line) this.stroke(id, q, to.away);
    else if (m.did === "drag") {
      if (q.on?.id === "globe" && !this.pinch) { q.on.mesh.rotation.y += (here.x - was.x) * 3; q.on.mesh.rotation.x = Math.max(-1.2, Math.min(1.2, q.on.mesh.rotation.x - (here.y - was.y) * 2)); this.spin = 0; }
      else if (q.on && !this.pinch) {
        // Pull the hand back and what it holds comes too. Smoothed, because distance is the least sure thing a camera sees.
        q.reach += (Math.min(2.4, Math.max(0.5, to.away / q.away)) - q.reach) * 0.15;
        q.on.mesh.position.copy(q.ray.at(q.dist * (id.startsWith("hand") ? q.reach : 1), new THREE.Vector3())).add(q.off); this.near(q.on);
      } else if (!q.on && !xr) this.yaw += (here.x - was.x) * 0.9;
    } else if (m.did === "tap") { if (q.on && q.spot) q.on.sheet?.press?.(q.spot); this.let(id, q); }
    else if (m.did === "drop") this.let(id, q);
    q.down = down;
    if (wasDown && !down) q.on = null;
    this.both(); this.heat();
    const f = down && q.on ? null : this.find(q.ray), d = f ? f.dist - 0.01 : q.on ? q.dist * q.reach : 1.25;
    q.mark.visible = id !== "mouse" && (!!f || !!q.on || !!q.line || id.startsWith("hand")); q.mark.position.copy(q.ray.at(d, new THREE.Vector3())); q.mark.quaternion.copy(this.camera.quaternion); q.mark.scale.setScalar((down ? 0.008 : 0.014) * d);
  }
  private near(p: Panel) { const v = p.mesh.position, d = v.length(); if (d < 0.45) v.setLength(0.45); else if (d > 3.5) v.setLength(3.5); v.y = Math.max(-1.2, Math.min(1.2, v.y)); this.face(p); }
  private let(id: string, q: Pointer) { if (q.on) { this.keep(q.on); this.moved(); } const w = this.wet.get(id); if (w) { this.drawing.push(w); this.wet.delete(id); this.moved(); } q.line = null; q.on = null; }

  /** Two hands on one thing make it bigger and smaller, and carry it. */
  private both() {
    const held = [...this.pointers.values()].filter((q) => q.press.down && !q.line), [a, b] = held, p = a?.on ?? b?.on;
    if (held.length < 2 || !p) { this.pinch = null; return; }
    const dist = p.mesh.position.length(), u = a.ray.at(dist, new THREE.Vector3()), v = b.ray.at(dist, new THREE.Vector3()), gap = Math.max(0.03, u.distanceTo(v));
    if (this.pinch?.id !== p.id) this.pinch = { gap, size: p.size, id: p.id };
    p.size = Math.min(2.6, Math.max(0.35, (this.pinch.size * gap) / this.pinch.gap)); this.scale(p);
    p.mesh.position.copy(u.add(v).multiplyScalar(0.5)).setLength(dist); this.near(p);
  }
  /** Lights up whatever is being pointed at. */
  private heat() {
    const hot = new Map<PanelId, string | null>();
    for (const q of this.pointers.values()) { if (!q.seen || performance.now() - q.seen > 500) continue; const f = q.on ? null : this.find(q.ray); if (f?.spot) hot.set(f.p.id, f.spot); else if (q.on && q.spot) hot.set(q.on.id, q.spot); }
    for (const p of this.panels.values()) { const h = hot.get(p.id) ?? null; if (h !== p.hot) { p.hot = h; this.paint(p); } }
  }

  /* ── hands ── */
  hands(hands: Hand[], pic: { w: number; h: number }, skip: Set<string>) {
    this.wake(); const flat = (x: number, y: number) => onScreen(x, y, pic, this.box); let n = 0; const m = new THREE.Matrix4(), s = new THREE.Vector3(), none = new THREE.Quaternion();
    for (const side of ["Left", "Right"] as const) {
      const h = hands.find((x) => x.side === side), id = `hand${side}`; if (!h || skip.has(id)) { if (this.pointers.has(id)) this.point(id, null, false); if (!h) continue; }
      const away = handAway(h.size, pic, this.box, FOV);
      if (!skip.has(id)) { const g = flat(h.grip.x, h.grip.y); this.point(id, { ray: this.through(g.x, g.y), flat: g, away }, h.pinch); }
      const at = h.pts.map((p) => { const f = flat(p.x, p.y), r = this.through(f.x, f.y); return r.at(away / Math.max(0.2, r.direction.dot(this.camera.getWorldDirection(new THREE.Vector3()))), new THREE.Vector3()); });
      const ball = (v: THREE.Vector3, r: number) => { if (n < 320) this.hide.setMatrixAt(n++, m.compose(v, none, s.setScalar(r))); };
      for (const [a, b] of BONES) for (let i = 0; i <= 4; i++) ball(at[a].clone().lerp(at[b], i / 5), a === 0 || (a >= 5 && a % 4 === 1 && b % 4 === 1) ? FINGER * 1.5 : FINGER);
      for (const k of [5, 9, 13, 17]) for (const t of [0.35, 0.7]) ball(at[0].clone().lerp(at[k], t), 0.019);
    }
    this.hide.count = n; this.hide.instanceMatrix.needsUpdate = true;
  }

  /* ── drawing in the air ── */
  private stroke(id: string, q: Pointer, away: number) {
    const v = q.ray.at(id.startsWith("hand") ? Math.min(1.1, Math.max(0.5, away * 1.6)) : 0.95, new THREE.Vector3()), l = q.line!, n = l.length;
    if (n && Math.hypot(v.x - l[n - 3], v.y - l[n - 2], v.z - l[n - 1]) < 0.006) return;
    l.push(v.x, v.y, v.z); if (l.length < 6) return;
    this.wet.get(id)?.geometry.dispose(); const g = new LineGeometry(); g.setPositions(l);
    const had = this.wet.get(id); if (had) had.geometry = g; else { const line = new Line2(g, this.ink); line.frustumCulled = false; this.scene.add(line); this.wet.set(id, line); }
  }
  get drawn() { return this.drawing.length; }
  undo() { this.wake(); const l = this.drawing.pop(); if (l) { this.scene.remove(l); l.geometry.dispose(); } }
  wipe() { while (this.drawing.length) this.undo(); }

  /* ── turning with the phone ── */
  /** The phone's own idea of which way it faces, so panels stay put as it turns. */
  lean(alpha: number, beta: number, gamma: number, screen: number) {
    const r = Math.PI / 180, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(beta * r, alpha * r, -gamma * r, "YXZ"));
    q.multiply(new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -screen * r));
    if (this.tiltFrom === null) { const d = new THREE.Vector3(0, 0, -1).applyQuaternion(q); this.tiltFrom = Math.atan2(-d.x, -d.z); }
    this.wake(); this.tilt = new THREE.Quaternion().setFromAxisAngle(UP, -this.tiltFrom).multiply(q);
  }
  still() { this.wake(); this.tilt = null; this.tiltFrom = null; }

  /* ── a real room, or a headset ── */
  async enter(mode: "immersive-ar" | "immersive-vr", over: HTMLElement, left: () => void) {
    const session = await navigator.xr!.requestSession(mode, { optionalFeatures: ["hand-tracking", "dom-overlay"], domOverlay: { root: over } } as XRSessionInit);
    this.xr = session; this.hide.count = 0; this.yaw = 0; if (mode === "immersive-vr") this.scene.background = new THREE.Color(0x141414);
    this.gl.xr.setReferenceSpaceType("local");
    session.addEventListener("end", () => { this.xr = null; this.scene.background = null; if (!this.dead) { this.camera.position.set(0, 0, 0); this.camera.fov = FOV; this.size(this.canvas.clientWidth, this.canvas.clientHeight); left(); } });
    await this.gl.xr.setSession(session);
  }
  leave() { void this.xr?.end(); }

  /** What you see, camera and all, as a picture. */
  async photo(video: HTMLVideoElement | null, mirror: boolean): Promise<Blob | null> {
    this.gl.render(this.scene, this.camera);
    const c = document.createElement("canvas"); c.width = this.canvas.width; c.height = this.canvas.height; const g = c.getContext("2d")!; g.fillStyle = "#141414"; g.fillRect(0, 0, c.width, c.height);
    if (video?.videoWidth) { const k = Math.max(c.width / video.videoWidth, c.height / video.videoHeight), w = video.videoWidth * k, h = video.videoHeight * k; g.save(); if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); } g.drawImage(video, (c.width - w) / 2, (c.height - h) / 2, w, h); g.restore(); }
    g.drawImage(this.canvas, 0, 0); return new Promise((r) => c.toBlob(r, "image/png"));
  }

  /** It draws while something is moving and rests when nothing is, or a phone gets hot holding still pictures up. */
  private wake(ms = 300) { this.until = Math.max(this.until, performance.now() + ms); }
  private tick() {
    if (this.dead || (!this.gl.xr.isPresenting && performance.now() > this.until)) return;
    if (this.gl.xr.isPresenting) for (const i of [0, 1]) {
      const c = this.gl.xr.getController(i); if (!c.userData.on || !c.visible) { if (this.pointers.get(`xr${i}`)?.seen) this.point(`xr${i}`, null, false); continue; }
      const o = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld), d = new THREE.Vector3(0, 0, -1).transformDirection(c.matrixWorld);
      this.point(`xr${i}`, { ray: new THREE.Ray(o, d), flat: { x: 0, y: 0 }, away: 1 }, !!c.userData.down);
    } else { this.camera.quaternion.setFromAxisAngle(UP, this.yaw); if (this.tilt) this.camera.quaternion.multiply(this.tilt); }
    const g = this.panels.get("globe"); if (g && this.spin > 0.0001) { g.mesh.rotation.y += this.spin; this.spin *= 0.996; this.wake(); }
    this.gl.render(this.scene, this.camera);
  }
  gone() { this.dead = true; void this.xr?.end().catch(() => {}); this.gl.setAnimationLoop(null); this.wipe(); for (const p of this.panels.values()) this.free(p); this.hide.geometry.dispose(); this.ink.dispose(); this.gl.dispose(); }
}

/** The land, painted flat and wrapped round. */
let world: Promise<THREE.Texture> | null = null;
function globe(): Promise<THREE.Texture> {
  return (world ??= (async () => {
    const [{ feature, mesh }, raw] = await Promise.all([import("topojson-client"), fetch("/geo/countries-50m.json").then((r) => r.json())]), W = 2048, H = 1024;
    const c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d")!; g.fillStyle = "#1a1a1a"; g.fillRect(0, 0, W, H);
    const line = (pts: number[][]) => { pts.forEach(([x, y], i) => { const px = ((x + 180) / 360) * W, py = ((90 - y) / 180) * H; if (i) g.lineTo(px, py); else g.moveTo(px, py); }); };
    const land = feature(raw, raw.objects.land) as unknown as { features?: { geometry: { type: string; coordinates: number[][][][] } }[]; geometry?: { coordinates: number[][][][] } };
    g.fillStyle = "#d6d6d2"; for (const f of land.features ?? [land as { geometry: { coordinates: number[][][][] } }]) for (const poly of f.geometry.coordinates) { g.beginPath(); for (const ring of poly) line(ring); g.fill("evenodd"); }
    g.strokeStyle = "#8c8c88"; g.lineWidth = 1; g.beginPath(); for (const l of (mesh(raw, raw.objects.countries, (a: unknown, b: unknown) => a !== b) as { coordinates: number[][][] }).coordinates) line(l); g.stroke();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })().catch((e) => { world = null; throw e; }));
}
export const ALL = PANELS.map((p) => p.id);
