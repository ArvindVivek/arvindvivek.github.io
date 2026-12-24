import { BlendFunction, BloomEffect, ChromaticAberrationEffect, EffectComposer, EffectPass, NoiseEffect, RenderPass, ToneMappingEffect, ToneMappingMode, VignetteEffect } from "postprocessing";
import * as THREE from "three";
import { loadAssets, type Assets } from "./assets";
import { makeHole } from "./hole";
import { makeEnv } from "./light";
import { makeDust, makePlanet, makeSky, Nebula } from "./sky";
import { PLACES, type PlaceId } from "./places";

type Tell = { progress: (n: number) => void; ready: () => void; place: (id: PlaceId) => void; hover: (id: PlaceId | null) => void; charge: (n: number) => void; awake: (on: boolean) => void };
type Thing = { id: PlaceId; group: THREE.Group; radius: number; spin: THREE.Vector3; drift: number };

const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp;
const ease = (t: number) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2);
const UP = new THREE.Vector3(0, 1, 0);

export class World {
  private renderer: THREE.WebGLRenderer; private composer!: EffectComposer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);
  private things = new Map<PlaceId, Thing>(); private assets!: Assets; private nebula = new Nebula(); private hole!: ReturnType<typeof makeHole>; private planet!: ReturnType<typeof makePlanet>; private dust!: ReturnType<typeof makeDust>;
  private head = new THREE.Group(); private ring = new THREE.Group(); private bones: Record<string, { bone: THREE.Object3D; rest: THREE.Quaternion }> = {}; private rocks: { o: THREE.Object3D; axis: THREE.Vector3; speed: number }[] = [];
  private torch = new THREE.SpotLight(0xdfeaff, 0, 0, 0.16, 0.9, 0); private key = new THREE.DirectionalLight(0xfff0dc, 1.9); private flame!: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private flameLight = new THREE.PointLight(0xffa040, 0, 14, 1.6);
  private aberration = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0004, 0.0004), radialModulation: true, modulationOffset: 0.25 }); private bloom!: BloomEffect;
  private sparks!: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>; private sparkData: { v: THREE.Vector3; life: number }[] = []; private sparkNext = 0;

  private at: PlaceId = "astronaut"; private pointer = new THREE.Vector2(0, 0); private smooth = new THREE.Vector2(0, 0); private seen = false; private down: { x: number; y: number; moved: number; thing: Thing | null; t: number } | null = null; private hovered: PlaceId | null = null;
  private flight: { t: number; time: number; from: THREE.Vector3; look: THREE.Vector3; bend: THREE.Vector3 } | null = null; private eye = new THREE.Vector3(); private look = new THREE.Vector3(); private zoom = 1; private zoomTo = 1; private orbit = new THREE.Vector2(); private orbitTo = new THREE.Vector2();
  private time = 0; private last = 0; private frame = 0; private charge = 0; private holding = false; private launch = -1; private awake = false; private wave = 0; private power = 0; private sky = 0; private flash = 0; private shake = 0; private slow = 0; private ratio: number; private dead = false; private started = false;
  private ray = new THREE.Raycaster(); private v = new THREE.Vector3(); private w = new THREE.Vector3(); private q = new THREE.Quaternion(); private stop = new AbortController();
  readonly small: boolean;

  constructor(private canvas: HTMLCanvasElement, private tell: Tell, private calm: boolean) {
    this.small = Math.min(innerWidth, innerHeight) < 600 || (navigator.hardwareConcurrency ?? 8) <= 4;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false });
    this.ratio = Math.min(devicePixelRatio, this.small ? 1.75 : 2); this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.renderer.info.autoReset = false;
  }

  async start() {
    const { renderer, scene } = this;
    this.nebula.paint(renderer, 0, 0); scene.add(makeSky(this.nebula.target.texture));
    scene.environment = makeEnv(renderer, false); scene.environmentIntensity = 0.55;
    const assets = (this.assets = await loadAssets(renderer.capabilities.getMaxAnisotropy(), makeEnv(renderer, true), this.tell.progress)); if (this.dead) return;

    // light: one warm key, blue edges from behind, and the visitor's own light
    this.key.position.set(5.5, 6.5, 6); this.key.castShadow = true; this.key.shadow.mapSize.setScalar(this.small ? 1024 : 2048); this.key.shadow.radius = 5; this.key.shadow.bias = -0.0004; this.key.shadow.normalBias = 0.03;
    const rim = new THREE.DirectionalLight(0x3f7dff, 4.6), rim2 = new THREE.DirectionalLight(0x5a9bff, 2.2); rim.position.set(-6, 3.5, -5); rim2.position.set(5, -1.5, -6);
    scene.add(this.key, this.key.target, rim, rim2, this.torch, this.torch.target);

    this.addAstronaut(assets); this.addShip(assets); this.addRocket(assets); this.addRocks(assets);
    this.hole = makeHole(this.nebula.target.texture, this.small ? 70 : 130); const h = this.thing("hole", 1); h.group.add(this.hole.mesh);
    this.planet = makePlanet(90, new THREE.Vector3(0.45, 0.75, -0.75)); this.planet.group.position.set(-14, -108, -58); scene.add(this.planet.group);
    this.dust = makeDust(this.small ? 260 : 700); scene.add(this.dust.dust);

    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: this.small ? 2 : 4 }); this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 0.9, luminanceSmoothing: 0.25, intensity: 0.5, radius: 0.62 }); const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false }); grain.blendMode.opacity.value = 0.045;
    this.composer.addPass(new EffectPass(this.camera, this.aberration)); this.composer.addPass(new EffectPass(this.camera, this.bloom, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL }), new VignetteEffect({ darkness: 0.55, offset: 0.28 }), grain));
    this.resize(); this.listen(); await renderer.compileAsync(scene, this.camera); if (this.dead) return;

    // Opening: a glint of gold, then the camera drifts back to show who it belongs to.
    const home = this.view("astronaut"); this.look.copy(home.look);
    if (this.calm) this.eye.copy(home.eye); else { this.eye.set(0.5, 0.95, 2.35); this.look.set(-0.05, 0.62, 0); this.flight = { t: 0, time: 5.6, from: this.eye.clone(), look: this.look.clone(), bend: new THREE.Vector3(1.6, 0.5, 0) }; }
    this.started = true; this.last = performance.now(); this.tick(this.last); this.tell.ready();
  }

  private thing(id: PlaceId, scale: number) { const p = PLACES[id], group = new THREE.Group(); group.position.set(...p.at); group.rotation.set(...p.turn); group.scale.setScalar(scale); this.scene.add(group); const t: Thing = { id, group, radius: p.radius, spin: new THREE.Vector3(), drift: 1 }; this.things.set(id, t); return t; }
  private pivot(o: THREE.Object3D, at: THREE.Vector3, to: THREE.Group, parent: THREE.Object3D) { to.position.copy(at); parent.add(to); to.updateMatrixWorld(true); to.attach(o); return to; }

  private addAstronaut({ astronaut: a }: Assets) {
    const t = this.thing("astronaut", 1), inner = new THREE.Group(); inner.add(a.scene); inner.position.y = -0.42; t.group.add(inner); inner.updateMatrixWorld(true);
    this.pivot(a.get("head"), new THREE.Vector3(0, 0.1, 0), this.head, inner);
    a.scene.traverse((o) => { if (o instanceof THREE.Bone) this.bones[o.name] = { bone: o, rest: o.quaternion.clone() }; });
  }
  private addShip({ ship: s }: Assets) {
    const t = this.thing("ship", 1); t.group.add(s.scene); t.group.updateMatrixWorld(true); this.pivot(s.get("ring"), new THREE.Vector3(), this.ring, t.group);
    const shard = new THREE.Group(); this.pivot(s.get("shard"), new THREE.Vector3(), shard, t.group); shard.position.set(1.7, 1.1, 4.3); shard.rotation.set(0.9, 0.5, 0.35); this.rocks.push({ o: shard, axis: new THREE.Vector3(0.3, 1, 0.2).normalize(), speed: 0.05 });
  }
  private addRocket({ rocket: r }: Assets) {
    const t = this.thing("rocket", 1); t.group.add(r.scene);
    const g = new THREE.CylinderGeometry(0.30, 0.04, 2.6, 40, 40, true); g.translate(0, -1.3, 0);
    this.flame = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, power: { value: 0 } },
      vertexShader: "varying float y; varying vec3 n, e; uniform float time, power; void main() { y = -position.y / 2.6; vec3 p = position; p.xz *= 1. + .16 * sin(y * 26. - time * 46.) * y; p.y *= power; vec4 v = modelViewMatrix * vec4(p, 1.); n = normalize(normalMatrix * normal); e = normalize(-v.xyz); gl_Position = projectionMatrix * v; }",
      fragmentShader: "varying float y; varying vec3 n, e; uniform float power; void main() { float up = max(1. - y, 0.); /* never negative: pow() would give NaN, and bloom spreads one NaN over the whole screen */ float core = pow(abs(dot(normalize(n), e)), 1.6), f = pow(up, 1.7) * core * min(power * 1.6, 1.); vec3 c = mix(vec3(1., .28, .03), vec3(.75, .85, 1.3), pow(up, 5.)); gl_FragColor = vec4(c * f * 5., 1.); }" }));
    this.flame.position.y = -1.42; this.flame.visible = false; this.flameLight.position.y = -2; t.group.add(this.flame, this.flameLight);
    const n = 1500, geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(n * 3), 3)); geo.setAttribute("life", new THREE.BufferAttribute(new Float32Array(n), 1)); this.sparkData = Array.from({ length: n }, () => ({ v: new THREE.Vector3(), life: 0 }));
    this.sparks = new THREE.Points(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { scale: { value: 1 } }, vertexShader: "attribute float life; varying float l; uniform float scale; void main() { l = life; vec4 v = modelViewMatrix * vec4(position, 1.); gl_PointSize = scale * mix(120., 26., life) / -v.z * step(.001, life); gl_Position = projectionMatrix * v; }", fragmentShader: "varying float l; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(mix(vec3(.10, .16, .42), vec3(2.6, 1.1, .3), pow(max(l, 0.), 3.)) * l * pow(max(1. - d, 0.), 2.) * .16, 1.); }" }));
    this.sparks.frustumCulled = false; this.scene.add(this.sparks);
  }
  private addRocks({ rock }: Assets) {
    // A loose river of stones from behind the ship to the front, thicker far away.
    let seed = 11; const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), n = this.small ? 18 : 32;
    for (let i = 0; i < n; i++) {
      const o = rock.get(`rock${i % 3}`).clone(), holder = new THREE.Group(); o.position.set(0, 0, 0); holder.add(o); const f = rand(), size = 0.10 + rand() ** 4 * 1.5, near = i < 5;
      holder.position.set(lerp(-34, 30, f) + (rand() - 0.5) * 9, lerp(12, -9, f) + (rand() - 0.5) * 7, near ? -7 - rand() * 5 : -24 - rand() * 34); holder.scale.setScalar(near ? 0.12 + rand() * 0.2 : size); holder.rotation.set(rand() * 6, rand() * 6, rand() * 6); this.scene.add(holder);
      this.rocks.push({ o: holder, axis: new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).normalize(), speed: 0.03 + rand() * 0.14 });
    }
  }

  /** Where the camera stands for a place. Narrow screens stand further back so the object still fits. */
  private view(id: PlaceId) {
    const p = PLACES[id], a = this.camera.aspect, back = a < 1 ? Math.min(1 / a, 2.1) ** 0.72 : 1, look = new THREE.Vector3(...p.at).add(new THREE.Vector3(...(a < 1 ? p.aimTall : p.aim)));
    return { look, eye: new THREE.Vector3(...p.at).add(new THREE.Vector3(...p.from).multiplyScalar(back)) };
  }
  go(id: PlaceId) {
    if (!this.started || (id === this.at && !this.flight)) return;
    this.release(); this.at = id; this.zoomTo = 1; this.orbitTo.set(0, 0); const to = this.view(id), far = this.eye.distanceTo(to.eye);
    const bend = this.v.copy(to.eye).sub(this.eye).cross(UP).normalize().multiplyScalar(-far * 0.16).clone().addScaledVector(UP, far * 0.05);
    this.flight = { t: 0, time: this.calm ? 0.01 : clamp(1.7 + far * 0.022, 1.8, 3.4), from: this.eye.clone(), look: this.look.clone(), bend }; this.tell.place(id);
  }

  /** The one thing each place lets you do, from the button or by pressing the object. */
  press() { const id = this.at; if (id === "ship") { this.awake = !this.awake; this.tell.awake(this.awake); } else if (id === "astronaut") this.wave = 1; else if (id === "rocket" && this.launch >= 0) return; else this.holding = true; }
  release() { if (this.holding && this.at === "rocket" && this.charge > 0.25 && this.launch < 0) { this.launch = 0; this.shake = 1; } this.holding = false; }

  private listen() {
    const on = { signal: this.stop.signal }, c = this.canvas;
    addEventListener("resize", () => this.resize(), on); addEventListener("pointermove", (e) => this.move(e), on); addEventListener("pointerup", (e) => this.up(e), on); addEventListener("pointercancel", () => { this.down = null; this.release(); }, on);
    c.addEventListener("pointerdown", (e) => { this.aim(e); if (!e.isPrimary) return; this.down = { x: e.clientX, y: e.clientY, moved: 0, thing: this.pick(), t: performance.now() }; if (this.down.thing?.id === "hole" && this.at === "hole") this.press(); c.setPointerCapture(e.pointerId); }, on);
    c.addEventListener("wheel", (e) => { e.preventDefault(); this.zoomTo = clamp(this.zoomTo * Math.exp(e.deltaY * 0.0011), 0.55, 1.5); }, { ...on, passive: false });
    let pinch = 0; c.addEventListener("touchmove", (e) => { e.preventDefault(); if (e.touches.length !== 2) { pinch = 0; return; } const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) this.zoomTo = clamp((this.zoomTo * pinch) / d, 0.55, 1.5); pinch = d; }, { ...on, passive: false });
    c.addEventListener("webglcontextlost", (e) => e.preventDefault(), on);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(this.frame); if (!document.hidden) { this.last = performance.now(); this.tick(this.last); } }, on);
  }
  private aim(e: PointerEvent) { this.pointer.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2); if (!this.seen) { this.seen = true; this.smooth.copy(this.pointer); } }
  private move(e: PointerEvent) {
    this.aim(e); const d = this.down;
    if (d && e.isPrimary) {
      const dx = e.clientX - d.x, dy = e.clientY - d.y; d.x = e.clientX; d.y = e.clientY; d.moved += Math.abs(dx) + Math.abs(dy);
      if (d.thing && d.thing.id === this.at && d.thing.id !== "hole") { d.thing.spin.set(dy * 0.0085, dx * 0.0085, 0).multiplyScalar(60); this.turn(d.thing, dx * 0.0085, dy * 0.0085); d.thing.drift = 0; }
      else { this.orbitTo.x = clamp(this.orbitTo.x - dx * 0.0032, -0.9, 0.9); this.orbitTo.y = clamp(this.orbitTo.y + dy * 0.0026, -0.5, 0.5); }
    } else { const h = e.target === this.canvas ? (this.pick()?.id ?? null) : null; if (h !== this.hovered) { this.hovered = h; this.tell.hover(h); } }
  }
  private up(e: PointerEvent) {
    const d = this.down; if (!d || !e.isPrimary) return; this.down = null; this.release();
    if (d.moved > 8 || performance.now() - d.t > 450) return;
    if (d.thing && d.thing.id !== this.at) this.go(d.thing.id); else if (d.thing && (d.thing.id === "ship" || d.thing.id === "astronaut")) this.press(); else if (!d.thing && this.at !== "astronaut") this.go("astronaut");
  }
  private turn(t: Thing, yaw: number, pitch: number) { this.v.set(1, 0, 0).applyQuaternion(this.camera.quaternion); t.group.quaternion.premultiply(this.q.setFromAxisAngle(UP, yaw)).premultiply(this.q.setFromAxisAngle(this.v, pitch)); }
  private pick() {
    this.ray.setFromCamera(this.pointer, this.camera); let best: Thing | null = null, near = Infinity;
    for (const t of this.things.values()) { const s = this.ray.ray.distanceToPoint(this.v.copy(t.group.position)), far = this.v.distanceTo(this.eye); if (s < Math.max(t.radius, far * 0.022) && far < near) { best = t; near = far; } }
    return best;
  }

  private resize() {
    const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.fov = w < h ? 42 : 32; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.composer.setSize(w, h);
    const s = (h * this.ratio) / 900; this.dust.uniforms.scale.value = s; this.sparks.material.uniforms.scale.value = s * 14;
    for (const id of ["ship", "rocket", "hole"] as const) { const p = PLACES[id], t = this.things.get(id)!, squeeze = clamp(this.camera.aspect / 1.6, 0.34, 1); if (this.at !== id) t.group.position.set(p.at[0] * squeeze, p.at[1] * (w < h ? p.lift : 1), p.at[2]); }
  }

  private tick = (now: number) => {
    if (this.dead) return; this.frame = requestAnimationFrame(this.tick);
    const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05); this.last = now; this.time += dt; this.step(dt); this.renderer.info.reset(); this.composer.render(dt);
    // Too slow for two seconds: draw fewer pixels, never change how it plays.
    this.slow = raw > 0.024 && raw < 0.5 ? this.slow + raw : Math.max(0, this.slow - raw * 2); if (this.slow > 2 && this.ratio > 1) { this.slow = 0; this.ratio = Math.max(1, this.ratio - 0.25); this.resize(); }
  };

  private step(dt: number) {
    const t = this.time, cam = this.camera, m = this.calm ? 0.25 : 1; this.smooth.x = damp(this.smooth.x, this.pointer.x, 5, dt); this.smooth.y = damp(this.smooth.y, this.pointer.y, 5, dt);
    // camera
    const to = this.view(this.at); this.v.set(...PLACES[this.at].at); const moved = this.w.copy(this.things.get(this.at)!.group.position); if (this.at === "rocket") { const h = this.home("rocket"); moved.sub(h).multiplyScalar(0.4).clampLength(0, 3.2).add(h); } // follow a launch, but let it get away
     if (this.at === "astronaut") moved.set(0, 0, 0); moved.sub(this.v); to.eye.add(moved); to.look.add(moved);
    this.zoom = damp(this.zoom, this.zoomTo, 5, dt); this.orbit.x = damp(this.orbit.x, this.orbitTo.x + this.smooth.x * 0.06 * m, 3.2, dt); this.orbit.y = damp(this.orbit.y, this.orbitTo.y - this.smooth.y * 0.04 * m, 3.2, dt);
    const arm = this.v.copy(to.eye).sub(to.look).multiplyScalar(this.zoom); arm.applyAxisAngle(UP, this.orbit.x).applyAxisAngle(this.w.copy(arm).cross(UP).normalize(), -this.orbit.y); to.eye.copy(to.look).add(arm);
    if (this.flight) {
      const f = this.flight; f.t = Math.min(1, f.t + dt / f.time); const e = ease(f.t), k = 4 * e * (1 - e); this.eye.lerpVectors(f.from, to.eye, e).addScaledVector(f.bend, k); this.look.lerpVectors(f.look, to.look, clamp(e * 1.35, 0, 1)); if (f.t >= 1) this.flight = null;
    } else { this.eye.copy(to.eye); this.look.copy(to.look); }
    this.shake = Math.max(0, this.shake - dt * 0.7); const j = (this.at === "rocket" ? this.charge * 0.35 + this.shake : this.at === "hole" ? this.charge * 0.5 : 0) * 0.035 * m * (this.eye.distanceTo(this.look) / 9);
    cam.position.copy(this.eye).add(this.v.set(Math.sin(t * 61), Math.sin(t * 73 + 2), Math.sin(t * 53 + 4)).multiplyScalar(j)); cam.lookAt(this.look); cam.rotateZ(this.at === "astronaut" ? Math.sin(t * 0.13) * 0.012 * m : 0);

    // things turn on after a push, then settle back into a slow drift
    for (const x of this.things.values()) {
      if (x.id === "hole") continue; const held = this.down?.thing === x && this.down.moved > 0;
      if (!held) { this.turn(x, x.spin.y * dt, x.spin.x * dt); x.spin.multiplyScalar(Math.exp(-dt * 0.9)); if (x.spin.lengthSq() < 0.02) x.drift = damp(x.drift, 1, 0.5, dt); } else x.spin.multiplyScalar(Math.exp(-dt * 6));
      const p = PLACES[x.id], rest = this.q.setFromEuler(new THREE.Euler(p.turn[0] + Math.sin(t * 0.21 + p.at[0]) * 0.09 * m, p.turn[1] + Math.sin(t * 0.16 + p.at[2]) * 0.13 * m, p.turn[2] + Math.sin(t * 0.19) * 0.07 * m)); if (!held && x.spin.lengthSq() < 0.05) x.group.quaternion.slerp(rest, 1 - Math.exp(-dt * 0.55 * x.drift));
    }
    this.moveAstronaut(t, dt, m); this.moveShip(dt); this.moveRocket(dt); this.moveHole(dt);
    for (const r of this.rocks) r.o.rotateOnAxis(r.axis, r.speed * dt * m);

    // the visitor's light, and shadows that follow whatever is in front of the camera
    this.ray.setFromCamera(this.smooth, cam); this.torch.position.copy(cam.position).addScaledVector(UP, 0.4); this.torch.target.position.copy(this.ray.ray.at(40, this.v)); this.torch.intensity = damp(this.torch.intensity, this.seen ? 1.3 : 0, 2, dt);
    const focus = this.things.get(this.at)!.group.position, s = this.at === "ship" ? 8 : 3.2, sc = this.key.shadow.camera; this.key.target.position.copy(focus); this.key.position.copy(focus).add(this.v.set(9, 10.6, 9.8)); if (sc.right !== s) { sc.left = sc.bottom = -s; sc.right = sc.top = s; sc.near = 2; sc.far = 34; sc.updateProjectionMatrix(); }
    this.dust.uniforms.time.value = t; this.planet.uniforms.time.value = t; this.planet.group.rotation.y = t * 0.0025;
    this.flash = Math.max(0, this.flash - dt * 0.8); const pull = this.at === "hole" ? this.charge : 0, fast = this.flight ? Math.sin(Math.PI * this.flight.t) * (this.started && this.flight.time < 5 ? 1 : 0.2) : 0; this.aberration.offset.setScalar(0.0004 + (pull * 0.006 + fast * 0.0016 + this.flash * 0.006) * m); this.bloom.intensity = 0.5 + this.flash * 9 + pull * 0.8;
    const fov = (cam.aspect < 1 ? 42 : 32) + (fast * 7 - pull * 7) * m; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
  }
  private home(id: PlaceId) { const p = PLACES[id], a = this.camera.aspect; return new THREE.Vector3(p.at[0] * clamp(a / 1.6, 0.34, 1), p.at[1] * (a < 1 ? p.lift : 1), p.at[2]); }

  private moveAstronaut(t: number, dt: number, m: number) {
    const g = this.things.get("astronaut")!; g.group.position.set(Math.sin(t * 0.23) * 0.07 * m, Math.sin(t * 0.31) * 0.11 * m, 0);
    // The head follows the light, as far as a neck allows.
    const watch = this.at === "astronaut" && !this.flight ? 1 : 0.2, x = this.smooth.x * 0.55 * watch, y = -this.smooth.y * 0.34 * watch; this.head.rotation.set(damp(this.head.rotation.x, y + Math.sin(t * 0.4) * 0.03, 3, dt), damp(this.head.rotation.y, x, 3, dt), damp(this.head.rotation.z, -x * 0.22 + Math.sin(t * 0.27) * 0.04, 3, dt));
    this.wave = Math.max(0, this.wave - dt / 2.6); const lift = Math.sin(Math.PI * this.wave) ** 0.6 || 0, bend = (n: string, a: number, b: number, c: number) => { const k = this.bones[n]; if (k) k.bone.quaternion.copy(k.rest).multiply(this.q.setFromEuler(new THREE.Euler(a, b, c))); };
    bend("armL", Math.sin(t * 0.7) * 0.10, 0, Math.sin(t * 0.55) * 0.09 + lift * 0.55); bend("foreL", Math.sin(t * 0.62 + 1) * 0.12, 0, lift * (0.5 + Math.sin(t * 11) * 0.38)); bend("armR", Math.sin(t * 0.6 + 2) * 0.10, 0, Math.sin(t * 0.5 + 1) * 0.10); bend("foreR", Math.sin(t * 0.66 + 3) * 0.14, 0, Math.sin(t * 0.4) * 0.08);
    bend("legL", Math.sin(t * 0.52) * 0.14, 0, Math.sin(t * 0.37) * 0.05); bend("shinL", Math.sin(t * 0.52 - 0.8) * 0.16, 0, 0); bend("legR", Math.sin(t * 0.48 + 2.4) * 0.14, 0, 0); bend("shinR", Math.sin(t * 0.48 + 1.6) * 0.16, 0, 0); bend("chest", Math.sin(t * 0.45) * 0.03, Math.sin(t * 0.3) * 0.05, 0);
  }
  private moveShip(dt: number) {
    this.power = clamp(this.power + (this.awake ? dt / 3.6 : -dt / 1.4), 0, 1); this.assets.power.value = this.power; this.assets.time.value = this.time; const g = this.things.get("ship")!.group; g.updateMatrixWorld(true); this.assets.toShip.value.copy(g.matrixWorld).invert();
    this.ring.rotation.x += dt * (0.015 + 0.34 * this.power * this.power);
  }
  private moveRocket(dt: number) {
    const g = this.things.get("rocket")!, home = this.home("rocket"), u = this.flame.material.uniforms; let burn = 0;
    if (this.launch >= 0) { // up and away, then back from below on a slow drift
      this.launch += dt; const k = this.launch; if (k < 5) { this.v.set(0, 1, 0).applyQuaternion(g.group.quaternion); g.group.position.copy(home).addScaledVector(this.v, k * k * k * 1.3); burn = 1.25; } else if (k < 9.5) { const e = 1 - (k - 5) / 4.5; g.group.position.set(home.x, home.y - e * e * e * 16, home.z); burn = e * 0.5; g.spin.set(0, 0, 0); } else { this.launch = -1; g.group.position.copy(home); }
      this.charge = Math.max(0, this.charge - dt * 1.5);
    } else { this.charge = this.at === "rocket" ? clamp(this.charge + (this.holding ? dt / 1.8 : -dt * 1.2), 0, 1) : this.at === "hole" ? this.charge : 0; burn = this.at === "rocket" ? this.charge * 0.42 : 0; g.group.position.copy(home); g.group.position.y += Math.sin(this.time * 0.4 + 1) * 0.08; if (burn) g.group.position.x += Math.sin(this.time * 70) * 0.012 * this.charge; }
    u.time.value = this.time; u.power.value = damp(u.power.value, burn, 9, dt); this.flame.visible = u.power.value > 0.01; this.flameLight.intensity = u.power.value * 60; if (this.at === "rocket") this.tell.charge(this.launch >= 0 ? 0 : this.charge);
    const pos = this.sparks.geometry.attributes.position as THREE.BufferAttribute, life = this.sparks.geometry.attributes.life as THREE.BufferAttribute; this.v.set(0, -1, 0).applyQuaternion(g.group.quaternion);
    for (let i = burn > 0.05 ? Math.ceil(burn * 20) : 0; i > 0; i--) { const k = this.sparkNext++ % this.sparkData.length, s = this.sparkData[k]; s.life = 1; s.v.copy(this.v).multiplyScalar(3 + burn * 5).add(this.w.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.1 + burn)); this.w.copy(g.group.position).addScaledVector(this.v, 1.7 + Math.random() * 0.9); pos.setXYZ(k, this.w.x, this.w.y, this.w.z); }
    this.sparkData.forEach((s, i) => { if (s.life <= 0) return; s.life = Math.max(0, s.life - dt * 0.55); s.v.multiplyScalar(Math.exp(-dt * 1.4)); pos.setXYZ(i, pos.getX(i) + s.v.x * dt, pos.getY(i) + s.v.y * dt, pos.getZ(i) + s.v.z * dt); life.setX(i, s.life); }); pos.needsUpdate = life.needsUpdate = true;
  }
  private moveHole(dt: number) {
    const g = this.things.get("hole")!.group, u = this.hole.uniforms, unit = PLACES.hole.unit!; g.position.copy(this.home("hole")); this.hole.mesh.quaternion.copy(g.quaternion).invert().multiply(this.camera.quaternion); this.hole.mesh.scale.setScalar(unit); u.center.value.copy(g.position); u.unit.value = unit; u.time.value = this.time; u.lit.value = damp(u.lit.value, this.hovered === "hole" ? 1 : 0, 4, dt);
    u.turn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...PLACES.hole.turn))).transpose();
    if (this.at === "hole") { this.charge = clamp(this.charge + (this.holding ? dt / 3 : -dt * 0.9), 0, 1); this.tell.charge(this.charge); if (this.charge >= 1) { this.charge = 0; this.holding = false; this.flash = 1; this.sky = (this.sky + 1) % 2; this.nebula.paint(this.renderer, this.sky * 3 + Math.random() * 0.01, this.sky); this.go("astronaut"); this.things.get("astronaut")!.spin.set(2.4, 3.2, 0); } }
    u.pull.value = this.at === "hole" ? this.charge : damp(u.pull.value, 0, 3, dt);
  }

  dispose() { this.dead = true; this.stop.abort(); cancelAnimationFrame(this.frame); this.composer?.dispose(); this.renderer.dispose(); }
}
