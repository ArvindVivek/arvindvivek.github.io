import * as THREE from "three";
import { SunLight } from "three/addons/lights/SunLight.js";
import { loadAstronaut } from "./assets";
import { FLIGHT, Flight, type Steer } from "./flight";
import { Flyer } from "./flyer";
import { makeHole } from "./hole";
import { makeEnv } from "./light";
import { EDGE, HOLE, PLACE_IDS, PLACES, setPlace, SUN, type PlaceId } from "./map";
import { makeWake, Materials, type Wake } from "./materials";
import { Loader, Site, Swarm } from "./models";
import { installPcss } from "./render/pcss";
import { Pipeline, TIERS, type Tier } from "./render/pipeline";
import { makeDust, makeSky, Nebula, SKIES } from "./sky";

export type Hint = "fly" | "look" | "boost" | null;
export type Mark = { id: PlaceId; x: number; y: number; far: number; seen: boolean } | null;
/** What the page hears from the world. `mark` is called every frame it changes, so it must be cheap. */
export type Tell = { progress: (n: number) => void; ready: () => void; hint: (h: Hint, touch: boolean) => void; mark: (m: Mark) => void; act: (text: string | null) => void };

const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const KEYS: Record<string, [keyof Omit<Steer, "boost">, number]> = { KeyW: ["z", 1], KeyS: ["z", -1], KeyD: ["x", 1], KeyA: ["x", -1], Space: ["y", 1], KeyC: ["y", -1], KeyQ: ["roll", 1], KeyE: ["roll", -1] };
const TURNS: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const FIRST_SETS = ["hull", "mech", "trim", "rock"] as const;

export class World {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(45, 1, 0.3, 5500); private pipe!: Pipeline; private tier: Tier; private ratio: number;
  private flight = new Flight(); private flyer!: Flyer; private sites = new Map<PlaceId, Site>(); private wakes = new Map<PlaceId, Wake>(); private materials!: Materials; private kit: Swarm | null = null; private loader!: Loader; private seen = new Set<PlaceId>();
  private nebula = new Nebula(); private sky = makeSky(this.nebula.target.texture); private skyNow = 0; private hole!: ReturnType<typeof makeHole>; private dust!: ReturnType<typeof makeDust>; private sun = new SunLight(0xfff0dc, 3.2); private bounce = new THREE.DirectionalLight(0x2b5cc8, 0.5);
  private held = new Set<string>(); private steer: Steer = { x: 0, y: 0, z: 0, roll: 0, boost: false }; private aim = new THREE.Vector2(); private turning = new THREE.Vector2(); private stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; private drag = { id: -1, x: 0, y: 0, moved: 0 }; private touch = false;
  private eye = new THREE.Vector3(); private gaze = new THREE.Quaternion(); private arm = 8.5; private fov = 45; private shake = 0; private flash = 0; private opening = 0; private auto: { from: THREE.Vector3; to: THREE.Vector3; turn: THREE.Quaternion; id: PlaceId; t: number; time: number } | null = null;
  private time = 0; private last = 0; private frame = 0; private slow = 0; private started = false; private dead = false; private hint: Hint = null; private taught = false; private onMark = 0; private markId: PlaceId | null = null; private stop = new AbortController();
  private v = new THREE.Vector3(); private w = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(private canvas: HTMLCanvasElement, private tell: Tell, private calm: boolean) {
    const small = Math.min(innerWidth, innerHeight) < 600, weak = (navigator.hardwareConcurrency ?? 8) <= 4; this.tier = TIERS[small ? "low" : weak ? "mid" : "high"];
    installPcss(this.tier.pcss); this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false }); this.ratio = Math.min(devicePixelRatio, this.tier.ratio);
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.BasicShadowMap; this.renderer.info.autoReset = false;
  }

  async start() {
    const { renderer, scene } = this, manager = new THREE.LoadingManager(); let most = 0; manager.onProgress = (_, n, total) => this.tell.progress((most = Math.max(most, n / Math.max(total, 24)))); this.paintSky(0); scene.add(this.sky.sky);
    scene.environment = makeEnv(renderer, false); scene.environmentIntensity = 0.75; this.materials = new Materials(manager, Math.min(8, renderer.capabilities.getMaxAnisotropy()), this.tier.name === "high"); this.loader = new Loader(manager);
    this.sun.position.copy(SUN); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.setScalar(this.tier.shadow); s.camera.far = 380; s.radius = 18; s.bias = -0.0004; s.normalBias = 0.05; this.bounce.position.set(-0.17, -0.35, -0.9); scene.add(this.sun, this.bounce, new THREE.HemisphereLight(0x8fb0e8, 0x0a1020, 0.22));
    for (const id of PLACE_IDS) this.wakes.set(id, makeWake());
    const sets = Promise.all(FIRST_SETS.map((n) => this.optional(this.materials.load(n)))), body = loadAstronaut(manager, 8, makeEnv(renderer, true)); await sets; await this.optional(this.materials.loadDetail());
    this.flyer = new Flyer(await body); scene.add(this.flyer.group); const suit = await this.optional(this.loader.scene("suitkit")); if (suit) { this.flyer.wear(suit, (o) => { o.material = this.materials.get("suit", (o.material as THREE.Material).name, this.wakes.get("needle")!); }, this.tier.name === "low" ? 900 : 2400); scene.add(this.flyer.jets!.group); }
    await Promise.all([this.bring("leviathan", ["leviathan-far"], [140, 700]), this.bring("needle", ["needle"], [80, 400])]); if (this.dead) return; await this.addKit();
    this.hole = makeHole(this.nebula.target.texture, this.tier.name === "low" ? 60 : this.tier.name === "mid" ? 90 : 130); this.hole.mesh.position.set(...PLACES.hole.at); scene.add(this.hole.mesh); this.dust = makeDust(this.tier.name === "low" ? 300 : 700); scene.add(this.dust.lines);
    this.pipe = new Pipeline(renderer, scene, this.camera, this.flyer.group, this.tier); this.resize(); this.listen(); this.home(); await renderer.compileAsync(scene, this.camera); if (this.dead) return;
    this.opening = this.calm ? 0 : 1; this.started = true; this.last = performance.now(); this.tick(this.last); this.tell.ready(); this.later();
  }
  /** A file that is not there leaves its part of the world out instead of ending it. */
  private async optional<T>(p: Promise<T>): Promise<T | null> { try { return await p; } catch (e) { console.warn(e); return null; } }
  private async bring(id: PlaceId, files: string[], limits: number[]) {
    const scenes = await Promise.all(files.map((f) => this.optional(this.loader.scene(f)))); if (this.dead) return null; let site = this.sites.get(id);
    if (!site) { site = new Site(id, this.materials, this.wakes.get(id)!); setPlace(site.root, id); this.sites.set(id, site); this.scene.add(site.root); }
    const before = site.solids.length; for (const s of scenes) if (s) site.add(s, limits); this.flight.solids.push(...site.solids.slice(before)); return site;
  }
  private async addKit() { const site = this.sites.get("leviathan"), [kit, data] = await Promise.all([this.optional(this.loader.scene("kit")), this.optional(this.loader.sets("leviathan"))]); if (site && kit && data) this.kit = new Swarm(kit, data, site.root, this.materials.get("leviathan", "mech", site.wake), this.tier.name === "low" ? 220 : 400); }
  /** The rest arrives while you are already flying. */
  private async later() { await this.bring("leviathan", ["leviathan"], [140, 700]); if (this.dead || this.tier.name === "low") return; for (const n of ["hull", "mech", "trim"] as const) { await this.optional(this.materials.load(n, "2k")); if (this.dead) return; } }

  private paintSky(n: number) { const s = SKIES[(this.skyNow = n % SKIES.length)], u = this.sky.uniforms; this.nebula.paint(this.renderer, s); u.sunColor.value.copy(s.sun); u.tint.value.copy(s.planet); u.rim.value.copy(s.rim); this.sun.color.copy(s.sun); this.bounce.color.setRGB(s.rim.x * 0.6 + 0.06, s.rim.y * 0.6 + 0.06, s.rim.z * 0.6 + 0.06); }
  /** Back to where it all begins. */
  home() { this.auto = null; const f = this.flight; f.at.set(0, 0, 0); f.velocity.set(0, 0, 0); f.yaw = 0.05; f.pitch = 0.02; f.roll = 0; f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe?.taa.cut(); }
  /** For people who cannot use the flight keys: the suit flies there by itself. */
  goTo(id: PlaceId) { if (!this.started) return; const p = PLACES[id], to = new THREE.Vector3(...p.stand), m = new THREE.Matrix4().lookAt(to, this.v.set(...p.at), new THREE.Vector3(0, 1, 0)), far = to.distanceTo(this.flight.at); this.opening = 0; this.auto = { from: this.flight.at.clone(), to, turn: new THREE.Quaternion().setFromRotationMatrix(m), id, t: 0, time: this.calm ? 0.01 : clamp(2.5 + far / 190, 3, 11) }; }

  private listen() {
    const on = { signal: this.stop.signal }, c = this.canvas, typing = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest("a, button") !== null && (e.code === "Space" || e.code === "Enter"));
    addEventListener("keydown", (e) => { if (typing(e)) return; if (e.code in KEYS || e.code in TURNS || e.code.startsWith("Shift")) { this.held.add(e.code); if (e.code === "Space" || e.code in TURNS) e.preventDefault(); this.touch = false; this.wakeUp(); } }, on); addEventListener("keyup", (e) => this.held.delete(e.code), on); addEventListener("blur", () => this.held.clear(), on);
    addEventListener("resize", () => this.resize(), on); const look = (dx: number, dy: number, k: number) => { this.aim.x -= dx * k; this.aim.y -= dy * k; if (Math.abs(dx) + Math.abs(dy) > 2) this.learn("look"); };
    c.addEventListener("pointerdown", (e) => {
      this.wakeUp(); if (e.pointerType === "touch") { this.touch = true; c.setPointerCapture(e.pointerId); if (e.clientX < innerWidth / 2 && this.stick.id < 0) this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; else if (this.drag.id < 0) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; return; }
      if (e.button) return; c.setPointerCapture(e.pointerId); this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    }, on);
    addEventListener("pointermove", (e) => {
      if (document.pointerLockElement === c) { look(e.movementX, e.movementY, 0.0022); return; } if (e.pointerId === this.stick.id) { this.stick.dx = (e.clientX - this.stick.x) / 56; this.stick.dy = (e.clientY - this.stick.y) / 56; return; }
      if (e.pointerId === this.drag.id) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy); look(dx, dy, e.pointerType === "touch" ? 0.0052 : 0.0034); }
    }, on);
    const up = (e: PointerEvent) => { if (e.pointerId === this.stick.id) this.stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; if (e.pointerId === this.drag.id) { if (e.type === "pointerup" && e.pointerType !== "touch" && this.drag.moved < 5 && !document.pointerLockElement) Promise.resolve(c.requestPointerLock()).catch(() => undefined); this.drag.id = -1; } }; addEventListener("pointerup", up, on); addEventListener("pointercancel", up, on);
    c.addEventListener("contextmenu", (e) => e.preventDefault(), on); c.addEventListener("webglcontextlost", (e) => e.preventDefault(), on);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(this.frame); if (!document.hidden && this.started) { this.last = performance.now(); this.tick(this.last); } }, on);
  }
  /** Any input ends the opening at once. */
  private wakeUp() { if (this.opening > 0.12) this.opening = 0.12; this.auto = null; }
  private learn(did: Exclude<Hint, null>) { if (this.hint !== did) return; const next: Record<string, Hint> = { fly: "look", look: "boost", boost: null }; this.hint = next[did]; if (!this.hint) try { localStorage.setItem("flown", "1"); } catch { /* private window */ } setTimeout(() => { if (!this.dead) this.tell.hint(this.hint, this.touch); }, 700); }
  private teach() { if (this.taught) return; this.taught = true; let flown = false; try { flown = localStorage.getItem("flown") === "1"; } catch { /* private window */ } if (!flown) { this.hint = "fly"; this.tell.hint("fly", this.touch || matchMedia("(pointer: coarse)").matches); } }

  private resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.pipe.composer.setSize(w, h); this.flyer.jets?.resize((h * this.ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(this.fov / 2)))); }
  private tick = (now: number) => {
    if (this.dead) return; this.frame = requestAnimationFrame(this.tick); const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05); this.last = now; this.time += dt; this.step(dt); this.renderer.info.reset(); this.pipe.render(dt);
    // Too slow for two seconds: draw fewer pixels. It never changes how it flies.
    this.slow = raw > 0.0195 && raw < 0.5 ? this.slow + raw : Math.max(0, this.slow - raw * 2); if (this.slow > 2 && this.ratio > 0.75) { this.slow = 0; this.ratio = Math.max(0.75, this.ratio - 0.15); this.resize(); }
  };

  private readKeys() {
    const s = this.steer; s.x = s.y = s.z = s.roll = 0; for (const k of this.held) { const a = KEYS[k]; if (a) s[a[0]] += a[1]; const t = TURNS[k]; if (t) { this.aim.x += t[0] * 0.022; this.aim.y += t[1] * 0.018; } } s.boost = this.held.has("ShiftLeft") || this.held.has("ShiftRight");
    if (this.stick.id >= 0) { const r = Math.hypot(this.stick.dx, this.stick.dy); s.x = clamp(this.stick.dx, -1, 1); s.z = clamp(-this.stick.dy, -1, 1); if (Math.hypot(s.x, s.z) < 0.14) s.x = s.z = 0; s.boost = r > 1.7; } if (s.z || s.x || s.y) this.learn("fly"); if (s.boost && s.z) this.learn("boost");
  }
  private step(dt: number) {
    const f = this.flight, t = this.time, m = this.calm ? 0 : 1; this.readKeys(); if (this.opening > 0.12) { this.steer.x = this.steer.y = this.steer.z = 0; this.aim.set(0, 0); }
    this.turning.x = damp(this.turning.x, this.aim.x / Math.max(dt, 1e-3), 14, dt); this.turning.y = damp(this.turning.y, this.aim.y / Math.max(dt, 1e-3), 14, dt); this.aim.set(0, 0); this.turning.clampLength(0, 3.4); f.turn(this.turning.x * dt, this.turning.y * dt);
    if (this.auto) {
      const a = this.auto; a.t = Math.min(1, a.t + dt / a.time); const k = ease(a.t); this.v.lerpVectors(a.from, a.to, k); this.v.y += Math.sin(Math.PI * k) * a.from.distanceTo(a.to) * 0.08; f.velocity.copy(this.v).sub(f.at).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 260); f.at.copy(this.v);
      this.q.copy(f.look).slerp(a.turn, 1 - Math.exp(-dt * 2.2)); this.e.setFromQuaternion(this.q); f.yaw = this.e.y; f.pitch = this.e.x; f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.steer.z = a.t < 0.7 ? 1 : 0; this.steer.boost = a.t > 0.1 && a.t < 0.6; if (a.t >= 1) { this.auto = null; f.velocity.set(0, 0, 0); }
    } else { this.pull(dt); if (this.calm) this.steer.roll = 0; f.step(dt, this.steer); }
    if (f.bump > 8) this.shake = Math.min(1, f.bump / 60); const boosting = this.steer.boost && this.steer.z > 0;
    this.flyer.update(dt, t, f, this.steer, this.turning, this.calm); this.watch(dt, boosting, m); this.places(dt);
    this.materials.time.value = t; this.sky.uniforms.time.value = t; const speed = f.speed; this.materials.wash.value.set(f.at.x, f.at.y, f.at.z, clamp(speed / 20, 0, 1)); this.dust.uniforms.middle.value.copy(this.camera.position); this.dust.uniforms.velocity.value.copy(f.velocity).multiplyScalar(m);
    const h = this.hole; h.mesh.quaternion.copy(this.camera.quaternion); h.mesh.scale.setScalar(HOLE.radius); h.uniforms.center.value.copy(h.mesh.position); h.uniforms.unit.value = HOLE.radius; h.uniforms.time.value = t; h.uniforms.turn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(this.e.set(0.42, 0, 0.24, "YXZ"))).transpose();
    this.flash = Math.max(0, this.flash - dt * 1.6); this.pipe.bloom.intensity = 0.55 + this.flash * 12; this.pipe.split.offset.setScalar(0.00025 + (clamp(speed / 180, 0, 1) * 0.0009 + this.flash * 0.004) * m);
  }
  /** The chase camera: a soft spring behind him, further back when he hurries, closer when walls are near. */
  private watch(dt: number, boost: boolean, m: number) {
    const f = this.flight, c = this.camera, tall = c.aspect < 1; this.arm = damp(this.arm, (f.clear < 9 ? 5.5 : boost ? 10.5 : 8.5) * (tall ? 1.15 : 1), 2.4, dt); this.gaze.slerp(f.look, 1 - Math.exp(-dt * 11));
    const want = this.v.set(0, 1.55, this.arm).applyQuaternion(this.gaze).add(f.at); if (this.eye.distanceTo(want) > 400) this.eye.copy(want); this.eye.add(this.w.copy(f.velocity).multiplyScalar(dt)); this.eye.lerp(want, 1 - Math.exp(-dt * 9)); this.w.copy(this.eye).sub(want).clampLength(0, 1.6); this.eye.copy(want).add(this.w);
    this.q.copy(this.gaze).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), f.roll * 0.35 * m)); c.position.copy(this.eye); c.quaternion.copy(this.q);
    if (this.opening > 0) { // a glint of gold, around his shoulder, then the ship
      this.opening = Math.max(0, this.opening - dt / (this.opening > 0.12 ? 6.4 : 5)); const k = ease(clamp(1 - this.opening, 0, 1)), a = Math.PI * (1 - k) * 0.93, r = THREE.MathUtils.lerp(2.1, this.arm, k ** 1.6); this.w.set(Math.sin(a) * r, THREE.MathUtils.lerp(0.62, 1.55, k), Math.cos(a) * r).applyQuaternion(f.look).add(f.at);
      const at = this.v.set(0, THREE.MathUtils.lerp(0.52, 0.6, k), 0).add(f.at).lerp(new THREE.Vector3(0, 1.55, -60).applyQuaternion(f.look).add(f.at), k ** 6), look = new THREE.Matrix4().lookAt(this.w, at, new THREE.Vector3(0, 1, 0)); c.position.copy(this.w); c.quaternion.setFromRotationMatrix(look).slerp(this.q, k ** 8); if (this.opening === 0) this.teach();
    } else this.teach();
    this.shake = Math.max(0, this.shake - dt * 2.5); if (this.shake) c.position.add(this.w.set(Math.sin(this.time * 71), Math.sin(this.time * 83 + 2), Math.sin(this.time * 63 + 4)).multiplyScalar(this.shake * 0.06 * m));
    this.fov = damp(this.fov, (tall ? 62 : 45) + (boost ? 11 * m : 0), 3, dt); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
  /** The black hole's pull, and the soft edge of the world. */
  private pull(dt: number) {
    const f = this.flight; this.v.set(...PLACES.hole.at).sub(f.at); const d = this.v.length(); if (d < HOLE.feel) f.velocity.addScaledVector(this.v, (dt * Math.min(60, 2 * (HOLE.feel / d) ** 1.7)) / d);
    if (d < HOLE.lost) { this.cross(); const g = this.sites.get("gate")?.root ?? setPlace(new THREE.Object3D(), "gate"); f.at.set(0, 0, 14).applyMatrix4(g.matrixWorld); this.w.set(...PLACES.leviathan.at).sub(f.at).normalize(); f.yaw = Math.atan2(-this.w.x, -this.w.z); f.pitch = Math.asin(this.w.y); f.velocity.copy(this.w).multiplyScalar(60); f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe.taa.cut(); }
    const out = f.at.distanceTo(EDGE.at) - EDGE.radius; if (out > 0) f.velocity.addScaledVector(this.v.copy(EDGE.at).sub(f.at).normalize(), dt * Math.min(140, out * 2.2));
  }
  private cross() { this.flash = 1; this.paintSky(this.skyNow + 1); }
  private stir(id: PlaceId, from: THREE.Vector3) { const w = this.wakes.get(id)!; if (w.reach.value < 0) { w.from.value.copy(from); w.reach.value = 0; this.seen.add(id); } }
  private places(dt: number) {
    const at = this.flight.at, eye = this.camera.position; for (const s of this.sites.values()) { s.detail(eye); s.move(dt); } this.kit?.cull(eye);
    const ship = this.sites.get("leviathan"); if (ship?.inside("TR_wake", at)) this.stir("leviathan", ship.point("TR_wake")); const n = this.sites.get("needle"); if (n) { const near = n.inside("TR_board", at); if (near) this.stir("needle", n.point("TR_board")); for (const p of ["PV_canopy", "PV_radl", "PV_radr"]) n.open(p, near ? 1 : 0); }
    for (const w of this.wakes.values()) if (w.reach.value >= 0 && w.reach.value < 900) w.reach.value += dt * 60;
    // A ring and a word on whatever you look at for a moment.
    let best: PlaceId | null = null, least = Math.cos(THREE.MathUtils.degToRad(8)); this.v.set(0, 0, -1).applyQuaternion(this.camera.quaternion); for (const id of PLACE_IDS) { const p = PLACES[id], d = this.w.set(...p.at).sub(eye), far = d.length(); if (far < p.radius * 1.6) continue; const k = d.divideScalar(far).dot(this.v); if (k > least) { least = k; best = id; } }
    this.onMark = best && best === this.markId ? this.onMark + dt : 0; this.markId = best; if (best && this.onMark > 0.4 && this.opening === 0) { this.w.set(...PLACES[best].at); const far = this.w.distanceTo(at); this.w.project(this.camera); this.tell.mark({ id: best, x: this.w.x * 0.5 + 0.5, y: 0.5 - this.w.y * 0.5, far, seen: this.seen.has(best) }); } else this.tell.mark(null);
  }
  /** For tests and tuning: where the flyer is, and how the world is doing. */
  get state() { return { at: this.flight.at.toArray(), speed: this.flight.speed, look: [this.flight.yaw, this.flight.pitch], ratio: this.ratio, triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, top: FLIGHT.boost, awake: [...this.seen] }; }
  place(at: [number, number, number], yaw: number, pitch: number) { this.opening = 0; this.auto = null; const f = this.flight; f.at.set(...at); f.velocity.set(0, 0, 0); f.yaw = yaw; f.pitch = pitch; f.look.setFromEuler(this.e.set(pitch, yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe.taa.cut(); }

  dispose() { this.dead = true; this.stop.abort(); cancelAnimationFrame(this.frame); if (document.pointerLockElement === this.canvas) document.exitPointerLock(); this.flyer?.jets?.dispose(); this.pipe?.dispose(); this.renderer.dispose(); }
}
