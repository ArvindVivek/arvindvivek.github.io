import * as THREE from "three";
import { SunLight } from "three/addons/lights/SunLight.js";
import { loadAstronaut } from "./assets";
import { FLIGHT, Flight, SHIP, SUIT, type Steer } from "./flight";
import { Belt, makeFilm } from "./effects";
import { Flyer } from "./flyer";
import { Drifting } from "./loose";
import { Thrusters } from "./thrusters";
import { makeHole } from "./hole";
import { makeEnv } from "./light";
import { EDGE, HOLE, PLACE_IDS, PLACES, setPlace, SUN, type PlaceId } from "./map";
import { makeWake, Materials, type Wake } from "./materials";
import { Loader, Site, Swarm } from "./models";
import { installPcss } from "./render/pcss";
import { Pipeline, pick, TIERS, type Tier } from "./render/pipeline";
import { Water } from "./water";
import { mix, type Shot, type Sound, type Source } from "./sound";
import { makeDrift, makeLeaves } from "./drift";
import { makeDust, makeSky, Nebula, SKIES } from "./sky";

export type Hint = "fly" | "look" | "boost" | "zoom" | null;
/** What the visitor chose. Auto picks by device and adapts; the other two stay as they are. */
export type Graphics = "auto" | "quality" | "performance";
/** Where to go on from when the world is built again with other graphics. */
export type Resume = { at: [number, number, number]; look: [number, number]; sky: number; zoom: number };
export type Mark = { id: PlaceId; x: number; y: number; far: number; seen: boolean } | null;
/** What the page hears from the world. `mark` is called every frame it changes, so it must be cheap. */
export type Tell = { progress: (n: number) => void; ready: () => void; hint: (h: Hint, touch: boolean) => void; mark: (m: Mark) => void; act: (text: string | null) => void; /** where the thumb rests and how far it is pushed, in pixels */ stick: (s: { x: number; y: number; dx: number; dy: number } | null) => void; lost: () => void };

const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
const KEYS: Record<string, [keyof Omit<Steer, "boost">, number]> = { KeyW: ["z", 1], KeyS: ["z", -1], KeyD: ["x", 1], KeyA: ["x", -1], Space: ["y", 1], KeyC: ["y", -1], KeyQ: ["roll", 1], KeyE: ["roll", -1] };
const TURNS: Record<string, [number, number]> = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
const FIRST_SETS = ["hull", "mech", "trim", "rock"] as const;

/** How near the Needle you can climb in, in meters: anywhere along its 19 m length counts as beside it. */
const REACH = 24;
/** How high the camera rides, as a share of its distance. It always looks straight at him, so he stays in the middle at any zoom and what lies ahead shows over his head. */
const LIFT = 0.17;
/** Where else the camera may stand when there is no room behind him: up, down, left, right, and half way up on either side. In radians. */
const SIDES = [[0, 0], [-0.75, 0], [-1.25, 0], [0.7, 0], [0, 0.9], [0, -0.9], [-0.6, 1.2], [-0.6, -1.2]] as const;
const NEAREST = 0.4, FURTHEST = 4;
/** Where a flight by keyboard goes on to once it stands before a place, in the place's own space: through the Garden's iris, through the Gate. */
const INTO: Partial<Record<PlaceId, THREE.Vector3[]>> = { garden: [new THREE.Vector3(0, 4, 38), new THREE.Vector3(0, 4.5, 14)], gate: [new THREE.Vector3(0, 0, -90)] };
/** Rooms with three lamps of their own. The three real lights go to the one he is in. */
const ROOMS = ["hangar", "hall", "core", "crew", "bridge", "pool"] as const;
/** Haze that stands in full sun has to be far thinner than in a dark room, or it hides what is behind it: the dome, the reactor room behind the breach, the bridge behind its window. */
const SUNLIT: Record<string, number> = { VL_dome: 0.0006, VL_core: 0.0022, VL_bridge: 0.0018 };
/** From this far, in meters, the breach shows the rooms behind it: a little further than its part of the ship stays in its near shape. */
const ROOMS_SHOW = 200;
/** From this size in meters a part of the big ship casts its own shadow. */
const BIG = 6;

export class World {
  private renderer: THREE.WebGLRenderer; private scene = new THREE.Scene(); private camera = new THREE.PerspectiveCamera(45, 1, 0.3, 5500); private pipe!: Pipeline; private tier: Tier; private ratio: number; private most: number;
  private flight = new Flight(); private flyer!: Flyer; private sites = new Map<PlaceId, Site>(); private wakes = new Map<PlaceId, Wake>(); private materials!: Materials; private kit: Swarm | null = null; private bits: Swarm | null = null; private belt: Belt | null = null; private film: THREE.ShaderMaterial | null = null; private lock: THREE.ShaderMaterial | null = null; private pool: Water | null = null; private drifting: Drifting | null = null; private lit = ""; private beam: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | null = null; private side = 0; private glow = new THREE.PointLight(0x6fa8ff, 0, 420, 1.1); /* the film's light on the stones round it */ private dish = -1; private lamps = [0, 1, 2].map(() => new THREE.SpotLight(0xffb84a, 0, 60, 0.6, 0.7, 1.4)); private loader!: Loader; private seen = new Set<PlaceId>();
  private nebula = new Nebula(); private sky = makeSky(this.nebula.target.texture); private skyNow = 0; private hole!: ReturnType<typeof makeHole>; private dust!: ReturnType<typeof makeDust>; private sun = new SunLight(0xfff0dc, 3.2); private bounce = new THREE.DirectionalLight(0x2b5cc8, 0.5);
  private held = new Set<string>(); private steer: Steer = { x: 0, y: 0, z: 0, roll: 0, boost: false }; private aim = new THREE.Vector2(); private turning = new THREE.Vector2(); private stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; private drag = { id: -1, x: 0, y: 0, moved: 0 }; private touch = false;
  private eye = new THREE.Vector3(); private gaze = new THREE.Quaternion(); private arm = 8.5; /** the visitor's own distance, by wheel or pinch: 1 is normal */ private zoom = 1; private pinch = { id: -1, x: 0, y: 0 }; private fov = 45; private shake = 0; private flash = 0; private opening = 0; private auto: { from: THREE.Vector3; to: THREE.Vector3; turn: THREE.Quaternion; id: PlaceId; t: number; time: number; via: THREE.Vector3[]; straight?: boolean } | null = null; private rest = false; private zooming = 0; private stream: ReturnType<typeof makeDrift> | null = null; private motes: ReturnType<typeof makeDrift> | null = null; private mind = 0;
  private time = 0; private last = 0; private frame = 0; private slow = 0; private started = false; private dead = false; private hint: Hint = null; private taught = false; private onMark = 0; private markId: PlaceId | null = null; private stop = new AbortController();
  private v = new THREE.Vector3(); private w = new THREE.Vector3(); private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, "YXZ");

  constructor(private canvas: HTMLCanvasElement, private tell: Tell, private calm: boolean, private graphics: Graphics = "auto", private resume: Resume | null = null, private sound: Sound | null = null) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance", stencil: false, depth: false }); const gl = this.renderer.getContext(), named = gl.getExtension("WEBGL_debug_renderer_info"); this.tier = TIERS[graphics === "quality" ? "high" : graphics === "performance" ? "low" : pick(String(gl.getParameter(named ? named.UNMASKED_RENDERER_WEBGL : gl.RENDERER)), Math.min(innerWidth, innerHeight) < 600, navigator.hardwareConcurrency ?? 8)]; installPcss(this.tier.pcss);
    this.most = Math.min(devicePixelRatio, graphics === "quality" ? 2 : graphics === "performance" ? 1 : this.tier.ratio); this.ratio = this.most; if (resume) this.zoom = resume.zoom;
    this.renderer.toneMapping = THREE.NoToneMapping; this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.BasicShadowMap; this.renderer.info.autoReset = false;
  }

  async start() {
    const { renderer, scene } = this, manager = new THREE.LoadingManager(); let most = 0; manager.onProgress = (_, n, total) => this.tell.progress((most = Math.max(most, n / Math.max(total, 24)))); this.paintSky(this.resume?.sky ?? 0); scene.add(this.sky.sky);
    scene.environment = makeEnv(renderer, false); scene.environmentIntensity = 0.55; this.materials = new Materials(manager, Math.min(8, renderer.capabilities.getMaxAnisotropy()), this.tier.name === "high"); this.loader = new Loader(manager);
    this.sun.position.copy(SUN); this.sun.castShadow = true; const s = this.sun.shadow; s.mapSize.setScalar(this.tier.shadow); s.camera.far = 380; s.radius = 18; s.bias = -0.0004; s.normalBias = 0.05; this.bounce.position.set(-0.17, -0.35, -0.9); scene.add(this.sun, this.bounce, new THREE.HemisphereLight(0x8fb0e8, 0x16264a, 0.3));
    for (const id of PLACE_IDS) this.wakes.set(id, makeWake());
    const sets = Promise.all(FIRST_SETS.map((n) => this.optional(this.materials.load(n)))), body = loadAstronaut(manager, 8, makeEnv(renderer, true)); await sets; await this.optional(this.materials.loadDetail());
    this.flyer = new Flyer(await body); scene.add(this.flyer.group); const suit = await this.optional(this.loader.scene("suitkit")); if (suit) { this.flyer.wear(suit, (o) => { o.material = this.materials.get("suit", (o.material as THREE.Material).name, this.wakes.get("needle")!); }, this.tier.name === "low" ? 900 : 2400); scene.add(this.flyer.jets!.group); }
    await Promise.all([this.bring("leviathan", ["leviathan-far"], [140, 700]), this.bring("needle", ["needle"], [80, 400])]); if (this.dead) return; await this.addKit();
    this.hole = makeHole(this.nebula.target.texture, this.tier.bend); this.hole.mesh.position.set(...PLACES.hole.at); scene.add(this.hole.mesh); this.stream = makeDrift("hole", this.tier.hole); this.stream.points.position.set(...PLACES.hole.at); this.stream.points.rotation.set(0.42, 0, 0.24, "YXZ"); scene.add(this.stream.points); this.dust = makeDust(this.tier.dust); scene.add(this.dust.lines);
    this.pipe = new Pipeline(renderer, scene, this.camera, this.flyer.group, this.sun, this.tier); for (const l of this.lamps) scene.add(l, l.target); setPlace(this.glow, "gate"); scene.add(this.glow); this.makeEngines(); this.addHaze(); this.resize(); this.listen(); this.home(); if (this.resume) this.place(this.resume.at, ...this.resume.look); await renderer.compileAsync(scene, this.camera); if (this.dead) return;
    this.opening = this.calm || this.resume ? 0 : 1; this.started = true; this.last = performance.now(); this.pipe.warm(); this.tick(this.last); for (let i = 0; i < 4; i++) await new Promise((d) => requestAnimationFrame(d)); if (this.dead) return; this.opening = this.calm || this.resume ? 0 : 1; this.last = performance.now(); this.tell.ready(); this.later();
  }
  /** A file that is not there leaves its part of the world out instead of ending it. */
  private async optional<T>(p: Promise<T>): Promise<T | null> { try { return await p; } catch (e) { console.warn(e); return null; } }
  private async bring(id: PlaceId, files: string[], limits: number[]) {
    const scenes = await Promise.all(files.map((f) => this.optional(this.loader.scene(f)))); if (this.dead) return null; for (const s of scenes) await this.ready(id, s); if (this.dead) return null; let site = this.sites.get(id);
    if (!site) { site = new Site(id, this.materials, this.wakes.get(id)!); setPlace(site.root, id); this.sites.set(id, site); this.scene.add(site.root); }
    this.join(site, (to) => { for (const s of scenes) if (s) to.add(s, limits); }); return site;
  }
  private async addKit() { const site = this.sites.get("leviathan"), [kit, data] = await Promise.all([this.optional(this.loader.scene("kit")), this.optional(this.loader.sets("leviathan"))]); if (!site || !kit || !data) return;
    // Only big parts cast shadows: each caster is drawn twice more, and under a small part the ambient shading already does the work.
    const make = (big: boolean) => new Swarm(kit, data, site.root, this.materials.get("leviathan", "mech", site.wake), this.tier.name === "low" ? 220 : 400, (size) => size >= BIG === big, big); this.kit = make(true); this.bits = make(false); this.flight.solids.push(...this.kit.solids, ...this.bits.solids);
  }
  /** The rest arrives while you are already flying. */
  private async later() { await this.firm("needle"); await this.bring("leviathan", ["leviathan"], [140, 700]); if (this.dead) return; await this.firm("leviathan"); await this.inside(); if (this.dead) return; this.addHaze(); await this.places2(); if (this.dead) return; for (const id of ["relay", "gate", "garden"] as const) { await this.firm(id); if (this.dead) return; } if ( this.tier.name === "low") return; for (const n of ["hull", "mech", "trim"] as const) { await this.optional(this.materials.load(n, "2k")); if (this.dead) return; } }

  /** From here on he touches what is drawn at a place, to the triangle. */
  private async firm(id: PlaceId) { const s = this.sites.get(id); if (!s) return; const old = new Set(s.solids); await s.harden(); if (this.dead) return; const away = id === "needle" && (this.piloting || this.ride); this.flight.solids = [...this.flight.solids.filter((x) => !old.has(x)), ...(away ? [] : s.solids)]; }
  /** The rooms inside the Leviathan, and what drifts in them. */
  private async inside() {
    const s = this.sites.get("leviathan"), [rooms, data, kit] = await Promise.all([this.optional(this.loader.scene("leviathan-in")), this.optional(this.loader.sets("leviathan-in")), this.optional(this.loader.scene("kit"))]); if (this.dead || !s || !rooms) return; await this.ready("leviathan", rooms); if (this.dead) return;
    if (data) { const sets = data.sets.filter((x) => x.group === "loose"); this.drifting = new Drifting(rooms, sets, s.root, (slot) => this.materials.get("leviathan", slot, s.wake)); for (const o of [...rooms.children]) if (/^f\d\d_LOD/.test(o.name)) o.removeFromParent(); const fixed = { ...data, sets: data.sets.filter((x) => x.group !== "loose") }; if (kit && fixed.sets.length) { this.stuff = new Swarm(kit, fixed, s.root, this.materials.get("leviathan", "mech", s.wake), this.tier.name === "low" ? 160 : 400, () => true, false); this.flight.solids.push(...this.stuff.solids); } }
    s.add(rooms, [140], false); this.rooms = rooms; await this.firm("leviathan"); if (this.dead || !this.drifting) return; this.drifting.heard = (at, hard) => this.from("clank", at, 7, clamp(hard / 3, 0.08, 0.8), 0.12); this.scene.add(this.drifting.group); this.flight.solids.push(...this.drifting.solids);
  }
  private stuff: Swarm | null = null; private rooms: THREE.Object3D | null = null;

  private async places2() {
    const low = this.tier.name === "low", far = await Promise.all(["relay-far", "garden-far", "gate-far"].map((n) => this.optional(this.loader.scene(n)))); if (this.dead) return; const ids = ["relay", "garden", "gate"] as const, limits: Record<string, number[]> = { relay: [70, 350], garden: [200, 1e5], gate: [250, 900] };
    for (const [i, id] of ids.entries()) await this.ready(id, far[i]); if (this.dead) return;
    ids.forEach((id, i) => { const s = this.site(id); if (far[i]) s.add(far[i]!, limits[id]); });
    const rocks = await this.optional(this.loader.scene("rocks")); if (rocks && !this.dead) { this.belt = new Belt(rocks, this.materials.get("belt", "rock", makeWake()), this.tier.rocks); this.scene.add(this.belt.mesh); this.flight.solids.push(...this.belt.solids); }
    const [relay] = await Promise.all([this.optional(this.loader.scene("relay")), this.optional(this.materials.load("stone"))]); if (this.dead) return; await this.ready("relay", relay); if (this.dead) return; if (relay) { this.join(this.site("relay"), (s) => s.add(relay, limits.relay)); const g = new THREE.CylinderGeometry(0.035, 0.035, 600, 6, 1, true); g.translate(0, -300, 0); this.beam = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { on: { value: 0 } }, vertexShader: "varying float y; void main() { y = -position.y / 600.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying float y; uniform float on; void main() { float reach = smoothstep(on, on - .02, y); gl_FragColor = vec4(vec3(5., 2.6, .7) * reach * clamp(1. - y, 0., 1.) * step(.001, on), 1.); }" })); this.beam.frustumCulled = false; this.scene.add(this.beam); }
    const [gate, gateSets, flow, energy] = await Promise.all([this.optional(this.loader.scene("gate")), this.optional(this.loader.sets("gate")), this.optional(this.materials.image("flow-color-1k", false)), this.optional(this.materials.image("energy-color-1k", false))]); if (this.dead) return;
    await this.ready("gate", gate); if (this.dead) return;
    if (gate && gateSets) this.join(this.site("gate"), (s) => {  s.scatter(gate, gateSets, limits.gate); if (flow && energy) { this.film = makeFilm(flow, energy); this.motes = makeDrift("gate", this.tier.gate); s.root.add(this.motes.points); this.resize(); s.root.traverse((o) => { if (o instanceof THREE.Mesh && o.name.startsWith("film")) { o.material = this.film!; o.castShadow = false; o.renderOrder = 6; } }); } });
    const [garden, gardenSets] = await Promise.all([this.optional(this.loader.scene("garden")), this.optional(this.loader.sets("garden")), ...(["floor", "bark", "leaf"] as const).map((n) => this.optional(this.materials.load(n)))]); if (this.dead || !garden) return; await this.ready("garden", garden); if (this.dead) return;
    if (flow && energy) { this.lock = makeFilm(flow, energy); this.lock.uniforms.near.value = 0.6; }
    this.join(this.site("garden"), (s) => { if (gardenSets) s.scatter(garden, gardenSets, limits.garden, Object.fromEntries(["treea", "treeb", "treec"].map((t) => [t, [low ? 0 : 55, 1e5]]))); else s.add(garden, limits.garden); const skin = s.root.getObjectByName("skin_LOD0"); if (skin instanceof THREE.Mesh) { skin.visible = !!this.lock; if (this.lock) skin.material = this.lock; else skin.removeFromParent(); } const w = s.root.getObjectByName("pool_LOD0"); if (w) { this.pool = new Water(10, 6.5, this.tier.reflect, low ? 128 : 256); this.pool.heard = (size) => this.from("drip", this.pool!.pool.getWorldPosition(this.w), 9, size * 0.7, 0.09); this.pool.pool.rotation.x = -Math.PI / 2; const b = new THREE.Box3().setFromObject(w), c = b.getCenter(new THREE.Vector3()); s.root.worldToLocal(c); this.pool.pool.position.copy(c); w.removeFromParent(); s.root.add(this.pool.pool); this.pool.pool.add(makeLeaves(this.pool.drops, this.pool.uniforms.waves, 10, 6.5)); if (low) { const draw = this.pool.pool.onBeforeRender; let odd = false; this.pool.pool.onBeforeRender = function (...a) { if ((odd = !odd)) draw.apply(this, a); }; } /* a phone draws the mirror every other frame */ } }); this.resize(); this.addHaze(); this.probe("garden", "VL_dome", 1);
  }
  /** Builds a file's materials and sends its textures to the graphics chip before it is shown. Without this the first frame that sees it stands still. */
  private async ready(id: PlaceId, scene: THREE.Object3D | null) {
    if (!scene || !this.started) return; const seen = new Set<THREE.Texture>(); scene.traverse((o) => { if (!(o instanceof THREE.Mesh)) return; const m = this.materials.get(id, (o.material as THREE.Material).name, this.wakes.get(id)!); o.material = m; o.receiveShadow = true; if (m instanceof THREE.MeshStandardMaterial) for (const t of [m.map, m.normalMap, m.roughnessMap, m.emissiveMap]) if (t) seen.add(t); });
    await this.renderer.compileAsync(scene, this.camera, this.scene); for (const t of seen) { if (this.dead) return; this.renderer.initTexture(t); await new Promise((d) => requestAnimationFrame(d)); }
  }
  private site(id: PlaceId) { let s = this.sites.get(id); if (!s) { s = new Site(id, this.materials, this.wakes.get(id)!); setPlace(s.root, id); this.sites.set(id, s); this.scene.add(s.root); } return s; }
  private join(s: Site, add: (s: Site) => void) { const n = s.solids.length; add(s); this.flight.solids.push(...s.solids.slice(n)); }
  /** Haze boxes and the lamps that light them. */
  private addHaze() { const h = this.pipe.haze; h.fogs.length = 0; for (const s of this.sites.values()) for (const [n, o] of s.points) if (n.startsWith("VL_")) { const size = o.getWorldScale(new THREE.Vector3()); h.fogs.push({ box: o.matrixWorld.clone().invert(), density: SUNLIT[n] ?? (o.userData.density as number | undefined) ?? 0.006, round: n === "VL_dome", at: new THREE.Vector3().setFromMatrixPosition(o.matrixWorld), radius: size.length() }); } }
  /** Takes a picture all round from inside a place, so its shiny things mirror that place and not open space. */
  private probe(id: PlaceId, point: string, strength: number) {
    const s = this.sites.get(id), o = s?.points.get(point); if (!s || !o || this.tier.name === "low") return; const t = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.CubeCamera(0.3, 5000, t); c.position.setFromMatrixPosition(o.matrixWorld); s.detail(c.position); this.flyer.group.visible = false; const pool = this.pool?.pool; if (pool) pool.visible = false; this.scene.add(c); c.update(this.renderer, this.scene); c.removeFromParent(); this.flyer.group.visible = true; if (pool) pool.visible = true;
    const p = new THREE.PMREMGenerator(this.renderer); s.reflect(p.fromCubemap(t.texture).texture, strength); p.dispose(); t.dispose();
  }

  private paintSky(n: number) { const s = SKIES[(this.skyNow = n % SKIES.length)], u = this.sky.uniforms; this.nebula.paint(this.renderer, s); u.sunColor.value.copy(s.sun); u.tint.value.copy(s.planet); u.rim.value.copy(s.rim); this.sun.color.copy(s.sun); this.bounce.color.setRGB(s.rim.x * 0.6 + 0.06, s.rim.y * 0.6 + 0.06, s.rim.z * 0.6 + 0.06); }
  /** Back to where it all begins. */
  home() { this.auto = null; this.park(); const f = this.flight; f.at.set(0, 0, 0); f.velocity.set(0, 0, 0); f.yaw = 0.05; f.pitch = 0.05; f.roll = 0; f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe?.taa.cut(); }
  /** For people who cannot use the flight keys: the suit flies there by itself. */
  goTo(id: PlaceId) { if (!this.started || this.ride || (this.piloting && id === "needle")) return; const p = PLACES[id], mid = this.where(id, new THREE.Vector3()), to = new THREE.Vector3(...p.stand).sub(this.v.set(...p.at)).add(mid), m = new THREE.Matrix4().lookAt(to, mid, new THREE.Vector3(0, 1, 0)), far = to.distanceTo(this.flight.at); this.opening = 0; this.auto = { from: this.flight.at.clone(), to, turn: new THREE.Quaternion().setFromRotationMatrix(m), id, t: 0, time: this.calm ? 0.01 : clamp(2.5 + far / 190, 3, 11), via: [...(INTO[id] ?? [])] }; }
  /** The next stretch of a flight that goes into a place, in a straight line and facing ahead. */
  private leg(id: PlaceId, to: THREE.Vector3, via: THREE.Vector3[]) { const g = this.site(id).root.matrixWorld, end = to.clone().applyMatrix4(g), from = this.flight.at.clone(), m = new THREE.Matrix4().lookAt(from, end, new THREE.Vector3(0, 1, 0)); this.auto = { from, to: end, turn: new THREE.Quaternion().setFromRotationMatrix(m), id, t: 0, time: this.calm ? 0.01 : clamp(2 + from.distanceTo(end) / 60, 3, 9), via, straight: true }; }

  private listen() {
    const on = { signal: this.stop.signal }, c = this.canvas, typing = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest("a, button") !== null && (e.code === "Space" || e.code === "Enter"));
    addEventListener("keydown", (e) => { if (e.key === "Meta") this.held.clear(); /* a Mac never reports a key let go while Cmd is down */ if (typing(e)) return; if (e.code === "KeyF" && !e.repeat) { this.use(); return; } if (e.code === "Minus" || e.code === "Equal") { this.zoomBy(e.code === "Minus" ? 1.15 : 1 / 1.15); return; } if (e.code in KEYS || e.code in TURNS || e.code.startsWith("Shift")) { this.held.add(e.code); if (e.code === "Space" || e.code in TURNS) e.preventDefault(); this.touch = false; this.wakeUp(); } }, on); addEventListener("keyup", (e) => this.held.delete(e.code), on); addEventListener("blur", () => this.held.clear(), on);
    addEventListener("resize", () => this.resize(), on); const look = (dx: number, dy: number, k: number) => { this.aim.x -= dx * k; this.aim.y -= dy * k; if (Math.abs(dx) + Math.abs(dy) > 2) this.learn("look"); };
    c.addEventListener("pointerdown", (e) => {
      this.wakeUp(); if (e.pointerType === "touch") { this.touch = true; c.setPointerCapture(e.pointerId); if (e.clientX < innerWidth / 2 && this.stick.id < 0) { this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; this.tell.stick(this.stick); } else if (this.drag.id < 0) this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 }; else if (this.pinch.id < 0) this.pinch = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
      if (e.button) return; c.setPointerCapture(e.pointerId); this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: 0 };
    }, on);
    addEventListener("pointermove", (e) => {
      if (document.pointerLockElement === c) { look(e.movementX, e.movementY, 0.0022); return; } if (e.pointerId === this.stick.id) { this.stick.dx = (e.clientX - this.stick.x) / 56; this.stick.dy = (e.clientY - this.stick.y) / 56; this.tell.stick(this.stick); return; }
      if (this.pinch.id >= 0 && (e.pointerId === this.pinch.id || e.pointerId === this.drag.id)) { const p = this.pinch, d = this.drag, was = Math.hypot(p.x - d.x, p.y - d.y), t = e.pointerId === p.id ? p : d; t.x = e.clientX; t.y = e.clientY; this.zoomBy(was / Math.max(Math.hypot(p.x - d.x, p.y - d.y), 20)); return; }
      if (e.pointerId === this.drag.id) { const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y; this.drag.x = e.clientX; this.drag.y = e.clientY; this.drag.moved += Math.abs(dx) + Math.abs(dy); look(dx, dy, e.pointerType === "touch" ? 0.0052 : 0.0034); }
    }, on);
    addEventListener("wheel", (e) => { e.preventDefault(); this.zoomBy(Math.exp(clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) * (e.ctrlKey ? 0.008 : 0.0016))); }, { ...on, passive: false });
    const up = (e: PointerEvent) => { if (e.pointerId === this.pinch.id || e.pointerId === this.drag.id) this.pinch.id = -1; if (e.pointerId === this.stick.id) { this.stick = { id: -1, x: 0, y: 0, dx: 0, dy: 0 }; this.tell.stick(null); } if (e.pointerId === this.drag.id) { if (e.type === "pointerup" && e.pointerType !== "touch" && this.drag.moved < 5 && !document.pointerLockElement) Promise.resolve(c.requestPointerLock()).catch(() => undefined); this.drag.id = -1; } }; addEventListener("pointerup", up, on); addEventListener("pointercancel", up, on);
    c.addEventListener("contextmenu", (e) => e.preventDefault(), on); c.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.tell.lost(); }, on);
    document.addEventListener("visibilitychange", () => { cancelAnimationFrame(this.frame); if (!document.hidden && this.started) { this.last = performance.now(); this.tick(this.last); } }, on);
  }
  private zoomBy(k: number) { this.zoom = clamp(this.zoom * k, NEAREST, FURTHEST); this.zooming = 0.6; this.learn("zoom"); }
  /** Any input ends the opening at once. */
  private wakeUp() { this.rest = false; if (this.opening > 0.12) this.opening = 0.12; this.auto = null; }
  private learn(did: Exclude<Hint, null>) { if (this.hint !== did) return; const next: Record<string, Hint> = { fly: "look", look: "boost", boost: "zoom", zoom: null }; this.hint = next[did]; if (!this.hint) try { localStorage.setItem("flown", "1"); } catch { /* private window */ } setTimeout(() => { if (!this.dead) this.tell.hint(this.hint, this.touch); }, 700); }
  private teach() { if (this.taught) return; this.taught = true; let flown = false; try { flown = localStorage.getItem("flown") === "1"; } catch { /* private window */ } if (!flown) { this.hint = "fly"; this.tell.hint("fly", this.touch || matchMedia("(pointer: coarse)").matches); } }

  private resize() { const w = innerWidth, h = innerHeight; this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.renderer.setPixelRatio(this.ratio); this.pipe.composer.setSize(w, h); const scale = (h * this.ratio) / (2 * Math.tan(THREE.MathUtils.degToRad(this.fov / 2))); for (const j of [this.flyer.jets, this.engines]) j?.resize(scale); for (const d of [this.stream, this.motes]) if (d) d.uniforms.scale.value = scale; if (this.pool) (this.pool.spray.material as THREE.ShaderMaterial).uniforms.scale.value = scale; }
  private tick = (now: number) => {
    if (this.dead) return; this.frame = requestAnimationFrame(this.tick); const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05); this.last = now; this.time += dt; this.step(dt); this.renderer.info.reset(); this.pipe.render(dt);
    this.pace(raw);
  };
  /** Too slow for two seconds: draw fewer pixels. If that did not help, the screen itself is slow (a power-saving mode), so give them back.
   *  After ten smooth seconds, try more again, each time waiting longer. It never changes how it flies. */
  private pace(raw: number) {
    if (raw > 0.5 || this.graphics === "quality") return; this.mean = damp(this.mean, raw, 1.5, raw); const full = this.most, set = (r: number) => { this.ratio = r; this.slow = this.brisk = 0; this.resize(); };
    if (this.before) { this.stalled += raw; if (this.stalled < 2.5) return; if (this.mean > this.before * 0.93) { this.fixed = true; this.before = 0; set(full); return; } this.before = 0; }
    this.slow = raw > 0.0195 ? this.slow + raw : Math.max(0, this.slow - raw * 2); this.brisk = this.mean < 0.0185 ? this.brisk + raw : 0; if (this.brisk > 3) this.fixed = false;
    if (this.slow > 2 && this.ratio > 0.75 && !this.fixed) { this.before = this.mean; this.stalled = 0; if (this.raised) { this.wait *= 2; this.raised = false; } set(Math.max(0.75, this.ratio - 0.15)); } else if (this.slow > 6 && this.ratio <= 0.75 && !this.fixed) { this.pipe.strip(); this.slow = -1e9; } else if (this.brisk > this.wait && this.ratio < full) { this.raised = true; set(Math.min(full, this.ratio + 0.15)); }
  }

  private readKeys(dt: number) {
    const s = this.steer; s.x = s.y = s.z = s.roll = 0; for (const k of this.held) { const a = KEYS[k]; if (a) s[a[0]] += a[1]; const t = TURNS[k]; if (t) { this.aim.x += t[0] * 1.32 * dt; this.aim.y += t[1] * 1.08 * dt; } } s.boost = this.held.has("ShiftLeft") || this.held.has("ShiftRight");
    if (this.stick.id >= 0) { const r = Math.hypot(this.stick.dx, this.stick.dy); s.x = clamp(this.stick.dx, -1, 1); s.z = clamp(-this.stick.dy, -1, 1); if (Math.hypot(s.x, s.z) < 0.14) s.x = s.z = 0; s.boost = r > 1.7; } if (s.z || s.x || s.y) this.learn("fly"); if (s.boost && s.z) this.learn("boost");
  }
  private step(dt: number) {
    const f = this.flight, t = this.time, m = this.calm ? 0 : 1; this.readKeys(dt); if (this.opening > 0.12 || this.ride) { this.steer.x = this.steer.y = this.steer.z = 0; this.aim.set(0, 0); }
    this.turning.x = damp(this.turning.x, this.aim.x / Math.max(dt, 1e-3), 14, dt); this.turning.y = damp(this.turning.y, this.aim.y / Math.max(dt, 1e-3), 14, dt); this.aim.set(0, 0); this.turning.clampLength(0, 3.4); f.turn(this.turning.x * dt, this.turning.y * dt);
    if (this.ride) this.climb(dt); else if (this.auto) {
      const a = this.auto; a.t = Math.min(1, a.t + dt / a.time); const k = ease(a.t); this.v.lerpVectors(a.from, a.to, k); this.v.y += Math.sin(Math.PI * k) * a.from.distanceTo(a.to) * (a.straight ? 0 : 0.08); f.velocity.copy(this.v).sub(f.at).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 260); f.at.copy(this.v);
      this.q.copy(f.look).slerp(a.turn, 1 - Math.exp(-dt * 2.2)); this.e.setFromQuaternion(this.q); f.yaw = this.e.y; f.pitch = this.e.x; f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.steer.z = a.t < 0.7 ? 1 : 0; this.steer.boost = a.t > 0.1 && a.t < 0.6; if (a.t >= 1) { const next = a.via.shift(); if (next) this.leg(a.id, next, a.via); else { this.auto = null; f.velocity.set(0, 0, 0); this.rest = a.id === "hole"; } }
    } else { if (!this.rest) this.pull(dt); if (this.calm) this.steer.roll = 0; f.step(dt, this.steer); f.keep(EDGE.at, EDGE.radius, 150, dt); }
    if (f.bump > 8) this.shake = Math.min(1, f.bump / 60); if (f.bump > 1.4) this.hit(f.bump); const boosting = this.steer.boost && this.steer.z > 0;
    this.flyer.update(dt, t, f, this.steer, this.turning, this.calm); this.sail(dt, boosting); this.watch(dt, boosting, m); this.places(dt); this.hear(dt, boosting);
    this.materials.time.value = t; this.sky.uniforms.time.value = t; const speed = f.speed; this.drifting?.update(dt, f, this.piloting || this.ride ? 0 : this.steer.z > 0 ? (boosting ? 1 : 0.6) : 0); this.materials.wash.value.set(f.at.x, f.at.y, f.at.z, clamp(speed / 20, 0, 1)); this.dust.uniforms.middle.value.copy(this.camera.position); this.dust.uniforms.velocity.value.copy(f.velocity).multiplyScalar(m);
    const h = this.hole; h.mesh.quaternion.copy(this.camera.quaternion); h.mesh.scale.setScalar(HOLE.radius); h.uniforms.center.value.copy(h.mesh.position); h.uniforms.unit.value = HOLE.radius; h.uniforms.time.value = t; h.uniforms.turn.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(this.e.set(0.42, 0, 0.24, "YXZ"))).transpose();
    for (const d of [this.stream, this.motes]) if (d) { d.uniforms.time.value = t; } if (this.stream) this.stream.points.visible = f.at.distanceTo(h.mesh.position) < 1600; if (this.motes && this.film) { this.motes.uniforms.gold.value = this.film.uniforms.gold.value; this.motes.points.visible = this.film.uniforms.near.value > 0; }
    this.flash = Math.max(0, this.flash - dt * 1.6); this.pipe.bloom.intensity = 0.55 + this.flash * 3.5 * m; this.pipe.split.offset.setScalar(0.00025 + (clamp(speed / 180, 0, 1) * 0.0009 + this.flash * 0.004) * m);
  }
  /** The chase camera: a soft spring behind him, further back when he hurries, closer when walls are near. */
  private watch(dt: number, boost: boolean, m: number) {
    const f = this.flight, c = this.camera, tall = c.aspect < 1; this.arm = damp(this.arm, (this.piloting ? (boost ? 31 : 25) : f.clear < 9 ? 6.5 : boost ? 10.5 : 8.5) * (tall ? 1.15 : 1) * this.zoom, this.zooming > 0 ? 9 : 2.4, dt); this.zooming -= dt; this.gaze.slerp(f.look, 1 - Math.exp(-dt * 11));
    const want = this.v.set(0, this.arm * LIFT, this.arm).applyQuaternion(this.gaze).add(f.at); if (this.eye.distanceTo(want) > 400) this.eye.copy(want); this.eye.add(this.w.copy(f.velocity).multiplyScalar(dt)); this.eye.lerp(want, 1 - Math.exp(-dt * 9)); this.w.copy(this.eye).sub(want).clampLength(0, 1.6); this.eye.copy(want).add(this.w);
    // Never inside a wall: pulled in at once, let out again slowly.
    this.w.copy(this.eye).sub(f.at); const long = this.w.length(); this.w.divideScalar(long || 1); let free = f.reach(f.at, this.w, long, 0.4); const near = Math.min(long, this.piloting ? 13 : 3.2);
    // Back against a wall: look from over his shoulder, from above or below, wherever there is room.
    let best = 0; if (free < near) { let most = free; for (let i = 1; i < SIDES.length; i++) { const r = f.reach(f.at, this.swing(this.v, i), near, 0.4) - i * 0.05; if (r > most + 0.3) { most = r; best = i; } } } if (best !== this.lean) { this.leaning -= dt; if (this.leaning < 0) { this.lean = best; this.leaning = 0.35; } } else this.leaning = Math.max(this.leaning, best ? 0.35 : 0.1);
    this.tip.x = damp(this.tip.x, SIDES[this.lean][0], 5, dt); this.tip.y = damp(this.tip.y, SIDES[this.lean][1], 5, dt); if (Math.abs(this.tip.x) + Math.abs(this.tip.y) > 0.01) { this.w.applyQuaternion(this.q.copy(this.gaze).invert()).applyEuler(this.e.set(this.tip.x, this.tip.y, 0)).applyQuaternion(this.gaze); free = f.reach(f.at, this.w, long, 0.4); }
    free = Math.max(free, this.piloting ? 5 : 1.3) / (long || 1); this.room = free < this.room ? free : damp(this.room, Math.min(1, free), 2.5, dt); this.eye.copy(f.at).addScaledVector(this.w, long * Math.min(1, this.room));
    if (this.pool) { const p = this.pool, at = p.pool.worldToLocal(this.v.copy(this.eye)); if (at.z > -1.5 && at.z < 0.45 && p.within(at.x, at.y, 0.4)) { at.z = 0.45; this.eye.copy(p.pool.localToWorld(at)); } } // it stays above the water
    this.q.setFromRotationMatrix(new THREE.Matrix4().lookAt(this.eye, f.at, new THREE.Vector3(0, 1, 0).applyQuaternion(this.gaze))).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), f.roll * 0.35 * m)); c.position.copy(this.eye); c.quaternion.copy(this.q);
    this.mind = damp(this.mind, this.ride ? 1 : 0, 3.2, dt); const ship = this.sites.get("needle"); if (this.mind > 0.01 && ship && m) c.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(c.position, ship.root.position, new THREE.Vector3(0, 1, 0))), this.mind); // eyes on the cockpit while he climbs in
    if (this.opening > 0) { // a glint of gold, around his shoulder, then the ship
      this.opening = Math.max(0, this.opening - dt / (this.opening > 0.12 ? 6.4 : 5)); const k = ease(clamp(1 - this.opening, 0, 1)), a = Math.PI * (1 - k) * 0.93, r = THREE.MathUtils.lerp(2.1, this.arm, k ** 1.6); this.w.set(Math.sin(a) * r, THREE.MathUtils.lerp(0.62, this.arm * LIFT, k), Math.cos(a) * r).applyQuaternion(f.look).add(f.at);
      const at = this.v.set(0, THREE.MathUtils.lerp(0.52, 0, k), 0).add(f.at), look = new THREE.Matrix4().lookAt(this.w, at, new THREE.Vector3(0, 1, 0)); c.position.copy(this.w); c.quaternion.setFromRotationMatrix(look).slerp(this.q, k ** 8); if (this.opening === 0) this.teach();
    } else this.teach();
    this.shake = Math.max(0, this.shake - dt * 2.5); if (this.shake) c.position.add(this.w.set(Math.sin(this.time * 71), Math.sin(this.time * 83 + 2), Math.sin(this.time * 63 + 4)).multiplyScalar(this.shake * 0.06 * m));
    this.fov = damp(this.fov, (tall ? 62 : 45) + (boost ? 11 * m : 0), 3, dt); if (Math.abs(c.fov - this.fov) > 0.01) { c.fov = this.fov; c.updateProjectionMatrix(); }
  }
  /** The way from him to the camera, tipped to one of the other sides. */
  private swing(out: THREE.Vector3, i: number) { return out.copy(this.w).applyQuaternion(this.q.copy(this.gaze).invert()).applyEuler(this.e.set(SIDES[i][0], SIDES[i][1], 0)).applyQuaternion(this.gaze); }
  private lean = 0; private leaning = 0; private tip = new THREE.Vector2();
  /** The black hole's pull, and the soft edge of the world. */
  private pull(dt: number) {
    const f = this.flight; this.v.set(...PLACES.hole.at).sub(f.at); const d = this.v.length(); if (d < HOLE.feel) f.velocity.addScaledVector(this.v, (dt * Math.min(60, 2 * (HOLE.feel / d) ** 1.7)) / d);
    if (d < HOLE.lost) { this.seen.add("hole"); this.cross(); this.sound?.play("swallow"); const g = this.sites.get("gate")?.root ?? setPlace(new THREE.Object3D(), "gate"); f.at.set(0, 0, 14).applyMatrix4(g.matrixWorld); this.w.set(...PLACES.leviathan.at).sub(f.at).normalize(); f.yaw = Math.atan2(-this.w.x, -this.w.z); f.pitch = Math.asin(this.w.y); f.velocity.copy(this.w).multiplyScalar(60); f.look.setFromEuler(this.e.set(f.pitch, f.yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe.taa.cut(); }
    
  }
  private cross() { this.flash = 1; if (this.calm) this.canvas.animate([{ opacity: 0 }, { opacity: 1 }], 400); // a fade in place of the flash
    this.paintSky(this.skyNow + 1); }
  private stir(id: PlaceId, from: THREE.Vector3) { const w = this.wakes.get(id)!; if (w.reach.value < 0) { w.from.value.copy(from); w.reach.value = 0; this.seen.add(id); if (id !== "needle") { this.sound?.play("found", { level: 0.8 }); if (id !== "gate") this.sound?.play("wake", { level: id === "leviathan" ? 1 : 0.6 }); } } }
  private places(dt: number) {
    const at = this.flight.at, eye = this.camera.position; for (const s of this.sites.values()) { s.detail(eye); s.move(dt); } this.bits?.cull(eye); if (this.rooms) { const show = this.sites.get("leviathan")!.point("TR_core", this.w).distanceTo(eye) < ROOMS_SHOW; this.rooms.visible = show; if (this.stuff) { this.stuff.mesh.visible = show; if (show) this.stuff.cull(eye); } } if (this.kit) { this.kit.cull(eye); this.kit.mesh.castShadow = eye.distanceTo(this.w.set(...PLACES.leviathan.at)) < PLACES.leviathan.radius + 60; } // from further off their shadows are too small to see and would draw thousands of parts twice more
    this.belt?.update(eye, this.time, dt); this.gate(dt); this.relay(dt); this.garden(dt); this.light(dt);
    const ship = this.sites.get("leviathan"); if (ship?.inside("TR_wake", at)) this.stir("leviathan", ship.point("TR_wake")); if (ship) for (const d of [1, 2]) if (ship.points.has(`TR_door${d}`)) { const open = ship.inside(`TR_door${d}`, at) ? 1 : 0; if (open !== (this.doors[d] ?? 0)) { this.doors[d] = open; this.from(open ? "door" : "close", ship.point(`TR_door${d}`, this.w), 14); } ship.open(`PV_door${d}l`, open); ship.open(`PV_door${d}r`, open); } const n = this.sites.get("needle"); if (n) { const near = !this.piloting && at.distanceTo(n.root.position) < REACH; this.offer(this.ride ? null : this.piloting ? "leave" : near ? "board" : null); if (near) this.stir("needle", n.root.position); if (near !== this.beside) { this.beside = near; if (!this.piloting && !this.ride) this.sound?.play(near ? "leave" : "shut", { level: 0.35, cut: 2600 }); } for (const p of ["PV_canopy", "PV_radl", "PV_radr"]) n.open(p, near || this.ride ? 1 : 0); }
    for (const w of this.wakes.values()) if (w.reach.value >= 0 && w.reach.value < 900) w.reach.value += dt * 60;
    // A ring and a word on whatever you look at for a moment.
    let best: PlaceId | null = null, least = Math.cos(THREE.MathUtils.degToRad(8)); this.v.set(0, 0, -1).applyQuaternion(this.gaze); for (const id of PLACE_IDS) { if (this.piloting && id === "needle") continue; const p = PLACES[id], d = this.where(id, this.w).sub(eye), far = d.length(); if (far < p.radius * 1.6) continue; const k = d.divideScalar(far).dot(this.v); if (k > least) { least = k; best = id; } }
    this.onMark = best && best === this.markId ? this.onMark + dt : 0; this.markId = best; const clear = best && this.onMark > 0.4 ? (this.where(best, this.w), this.v.subVectors(this.w, eye), this.flight.reach(eye, this.w2v.copy(this.v).normalize(), this.v.length(), 0) > this.v.length() - PLACES[best].radius * 1.4) : false; // not through a wall
    if (best && clear && !this.ride && this.opening === 0) { this.where(best, this.w); const far = this.w.distanceTo(at); this.w.project(this.camera); this.tell.mark({ id: best, x: this.w.x * 0.5 + 0.5, y: 0.5 - this.w.y * 0.5, far, seen: this.seen.has(best) }); } else this.tell.mark(null);
  }
  // ---- what he hears ----
  private doors: number[] = []; private beside = false; private kicked = false; private hall = 0; private dome = 0; private struckAt = 0;
  /** Meters to a point, and which side of the picture it is on. */
  private side3(at: THREE.Vector3): Source { const far = at.distanceTo(this.flight.at); return { far, pan: this.w2v.copy(at).sub(this.camera.position).normalize().applyQuaternion(this.q.copy(this.camera.quaternion).invert()).x * 0.8 }; }
  /** A sound from a place: half as loud at `near` meters, and duller with distance. */
  private from(kind: Shot, at: THREE.Vector3, near: number, level = 1, gap = 0.08) { if (!this.sound) return; const { far, pan } = this.side3(at), k = level / (1 + (far / near) ** 2); this.sound.play(kind, { level: k, pan, cut: 1200 + 14000 * Math.min(1, near / Math.max(far, 1)), gap }); }
  /** He or the ship ran into something: rock, plate or a small loose thing, by how hard. */
  private hit(hard: number) {
    if (!this.sound || this.time - this.struckAt < 0.16) return; this.struckAt = this.time; const s = this.flight.struck, k = clamp(hard / 45, 0, 1), near = (id: PlaceId) => this.flight.at.distanceTo(this.w.set(...PLACES[id].at)) < PLACES[id].radius * 1.3, level = 0.2 + 0.8 * Math.sqrt(k), rate = (this.piloting ? 0.8 : 1) * (0.95 + Math.random() * 0.1);
    this.sound.play("thud", { level: level * 0.8, rate }); if (s?.loose && s.loose.mass < 200) this.sound.play("clank", { level, rate }); else if (s?.loose || near("garden") || near("gate")) this.sound.play("stone", { level, rate, take: 1 + k * 2 }); else this.sound.play("metal", { level, rate, take: 1 + k * 3 });
  }
  private hear(dt: number, boost: boolean) {
    const o = this.sound; if (!o) return; const f = this.flight, ship = this.sites.get("leviathan"), g = this.sites.get("garden"), gate = this.sites.get("gate"), relay = this.sites.get("relay"), at = f.at, s = this.steer, p = this.pool;
    if (boost !== this.kicked) { this.kicked = boost; if (this.piloting) o.play(boost ? "kick" : "ease", { gap: 0.5 }); else if (boost) o.play("kick", { level: 0.22, rate: 1.35, cut: 1800, gap: 0.5 }); }
    const rooms = ship ? Math.max(...["TR_hall", "TR_core", "TR_bridge"].map((n) => (ship.points.has(n) && ship.inside(n, at) ? 1 : 0)), ship.inside("TR_wake", at) ? 0.75 : 0) : 0; this.hall = damp(this.hall, rooms, 1.6, dt); this.dome = damp(this.dome, g?.inside("TR_inside", at) ? 1 : 0, 1.6, dt);
    let deep = 0, wade = 0, wash = 0; if (p && this.dome > 0.05) { const w = p.pool.worldToLocal(this.w.copy(at)); if (p.within(w.x, w.y, 0.3) && w.z > -4) { deep = clamp((1.05 - w.z) / 2.1, 0, 1); wade = f.speed; } wash = p.uniforms.wash.value; }
    const lit = this.dish > 5 && relay ? this.side3(relay.point("NZ_beam", this.w)) : null;
    o.update(dt, mix({ speed: this.ride ? 0 : f.speed, push: this.ride || this.opening > 0.12 ? 0 : clamp(Math.hypot(s.x, s.y, s.z), 0, 1), boost, piloting: this.piloting, ship: this.hall, dome: this.dome, deep, wade, wash,
      core: ship?.points.has("TR_core") ? this.side3(ship.point("TR_core", this.w)) : null, gate: gate ? this.side3(this.w.copy(gate.root.position)) : null, hole: this.side3(this.w.set(...PLACES.hole.at)), relay: lit }), Math.max(this.hall, this.dome * 0.35), clamp(deep * 4 - 3, 0, 1));
  }
  /** Three real lamps, lent to whichever room you are in. */
  private light(dt: number) {
    let room: string = this.lit, best = 170; for (const r of ROOMS) { const s = this.sites.get(r === "pool" ? "garden" : "leviathan"); if (!s?.points.has(`LT_${r}1`)) continue; let d = 0; for (let i = 1; i < 4; i++) d += s.point(`LT_${r}${i}`, this.w).distanceTo(this.flight.at) / 3; if (r === this.lit) d *= 0.8; if (d < best) { best = d; room = r; } } // the room he is in keeps them until the next is clearly nearer
    if (room !== this.lit) { let left = 0; for (const l of this.lamps) left = Math.max(left, (l.intensity = damp(l.intensity, 0, 9, dt))); if (left > 4) return; this.lit = room; }
    const near = room === "pool" ? "garden" : "leviathan", s = this.sites.get(near), name = `LT_${room}`, cones = this.pipe.haze.cones; cones.length = 0;
    this.lamps.forEach((l, i) => { const o = s?.points.get(`${name}${i + 1}`), on = o && this.wakes.get(near as PlaceId)!.reach.value > (room === "hangar" || room === "pool" ? 12 + i * 14 : 60); if (o) { const d = o.userData as { kind?: string; power?: number; range?: number; angle?: number; color?: string }; l.position.setFromMatrixPosition(o.matrixWorld); const under = d.kind === "point"; /* lamps under water shine up */ this.v.set(0, under ? 1 : -1, 0).transformDirection(o.matrixWorld); l.target.position.copy(l.position).add(this.v); l.target.updateMatrixWorld(); l.distance = d.range ?? 50; l.angle = clamp(d.angle ? (d.angle > 2 ? THREE.MathUtils.degToRad(d.angle) / 2 : d.angle) : 0.6, 0.2, 1.3); if (typeof d.color === "string") l.color.set(d.color); l.intensity = damp(l.intensity, on ? (d.power ?? 600) : 0, 3, dt); if (l.intensity > 1 && !under) cones.push({ at: l.position.clone(), dir: this.v.clone(), color: l.color, range: l.distance, angle: l.angle, power: Math.min(l.intensity / 500, 3) * 0.4 }); } else l.intensity = 0; });
  }
  private gate(dt: number) {
    const g = this.sites.get("gate"); if (!g) return; const at = this.v.copy(this.flight.at).applyMatrix4(this.w2.copy(g.root.matrixWorld).invert()), r = Math.hypot(at.x, at.y), far = at.length(); if (far < 640) this.stir("gate", this.w.set(0, 0, 640).applyMatrix4(g.root.matrixWorld)); const inner = g.pivots.get("PV_inner"); if (inner) inner.o.rotateZ(dt * 0.07);
    if (this.film) { const u = this.film.uniforms; u.time.value = this.time; u.near.value = clamp(1 - far / 420, 0, 1); this.glow.intensity = (900 + 900 * u.near.value) * THREE.MathUtils.smoothstep(far, 45, 130); /* it hangs in the middle of the ring, where it would burn out whoever flies through */ this.glow.color.setRGB(0.32, 0.6, 1).lerp(this.warm, u.gold.value); u.gold.value = damp(u.gold.value, ["leviathan", "relay", "garden"].every((p) => this.seen.has(p as PlaceId)) ? 1 : 0, 1, dt); u.hit.value.z += dt; }
    if (r < 80 && far < 200 && this.side && Math.sign(at.z) !== this.side) { this.cross(); this.sound?.play("cross"); if (this.film) this.film.uniforms.hit.value.set(at.x / 80, at.y / 80, 0); } this.side = Math.sign(at.z);
  }
  /** The satellite looks at you, then points its beam at the nearest place you have not seen. */
  private relay(dt: number) {
    const s = this.sites.get("relay"), p = s?.pivots.get("PV_dish"), nose = s?.points.get("NZ_beam"); if (!s || !p || !nose) return; if (this.dish < 0) { if (s.inside("TR_wake", this.flight.at)) { this.stir("relay", s.point("TR_wake")); this.dish = 0; this.from("servo", s.point("TR_wake", this.w), 60); } else return; } this.dish += dt; let goal = this.w.copy(this.flight.at);
    if (this.dish > 3.2) { let best = Infinity; for (const id of PLACE_IDS) if (!this.seen.has(id)) { const d = this.where(id, this.v).distanceTo(this.flight.at); if (d < best) { best = d; goal = this.w.copy(this.v); } } }
    const from = this.v.setFromMatrixPosition(nose.matrixWorld), now = new THREE.Vector3(0, -1, 0).transformDirection(nose.matrixWorld), want = this.level(goal.sub(from).normalize(), s.root, (p.o.userData.lowest as number | undefined) ?? -18), step = this.q.setFromUnitVectors(now, want), slow = new THREE.Quaternion().slerp(step, 1 - Math.exp(-dt * 1.4)), parent = p.o.parent!.getWorldQuaternion(new THREE.Quaternion()); p.o.quaternion.premultiply(parent.clone().invert().multiply(slow).multiply(parent)); p.o.updateMatrixWorld(true);
    if (this.beam) { nose.getWorldPosition(this.beam.position); this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), now); const u = this.beam.material.uniforms.on; u.value = this.dish > 5 ? damp(u.value, 1.02, 2.5, dt) : 0; }
  }
  /** Keeps a direction from pointing more than `lowest` degrees below a place's own level: any lower and the dish would cut its mast. */
  private level(way: THREE.Vector3, root: THREE.Object3D, lowest: number) {
    const turn = root.getWorldQuaternion(new THREE.Quaternion()), low = Math.sin(THREE.MathUtils.degToRad(lowest)); way.applyQuaternion(turn.clone().invert()); if (way.y < low) { const flat = Math.hypot(way.x, way.z) || 1, k = Math.sqrt(1 - low * low) / flat; way.set(way.x * k, low, way.z * k); } return way.applyQuaternion(turn);
  }
  private garden(dt: number) {
    const g = this.sites.get("garden"), p = this.pool; if (!g || !p) return; const inside = g.inside("TR_inside", this.flight.at), speed = this.flight.speed; if (inside) this.stir("garden", g.point("TR_inside")); p.pool.visible = g.root.position.distanceTo(this.camera.position) < 200;
    if (this.lock) this.lock.uniforms.time.value = this.time;
    const u = p.uniforms, f = this.flight, at = p.pool.worldToLocal(this.w.copy(f.at)), over = p.within(at.x, at.y, 0.5) && at.z < 8 && at.z > -1.5, up = this.v.set(0, 0, 1).transformDirection(p.pool.matrixWorld), jet = this.steer.y > 0 ? 1 : this.steer.z > 0 ? (this.steer.boost ? 0.8 : 0.45) : 0.12; u.lamp.value = damp(u.lamp.value, this.seen.has("garden") ? 1 : 0, 0.8, dt);
    const wash = over ? jet * clamp(1 - at.z / 8, 0, 1) : 0; u.wash.value = damp(u.wash.value, wash, 3, dt); if (!p.pool.visible) return; const feet = at.z - 1.05, climb = f.velocity.dot(up), along = f.velocity.clone().transformDirection(this.w2.copy(p.pool.matrixWorld).invert()).multiplyScalar(speed);
    // In the water: it holds him back, carries part of him, and is thrown up where he breaks it.
    if (over && feet < 0) { const deep = clamp(-feet / 1.6, 0, 1); f.velocity.multiplyScalar(Math.exp(-dt * deep * 2.4)); if (this.steer.y >= 0) f.velocity.addScaledVector(up, dt * deep * 5); const drag = Math.hypot(along.x, along.y); this.spill += dt * (Math.max(drag - 1.2, 0) * 2.2 + Math.abs(climb) * 0.8); if (this.spill > 0.12) { p.splash(at.x + along.x * 0.05, at.y + along.y * 0.05, Math.min(this.spill * 6, 2.2), along.x * 0.5, along.y * 0.5); this.spill = 0; } if (this.dry) this.sound?.play("splash", { take: 1 + clamp(-climb / 5, 0, 1) * 2, level: clamp(0.35 - climb * 0.12, 0.35, 1), gap: 0.4 }); if (this.dry) p.splash(at.x, at.y, clamp(-climb * 0.7, 0.6, 5), along.x * 0.3, along.y * 0.3); this.dry = false; }
    else { if (!this.dry && over) this.sound?.play("splash", { take: 1, level: clamp(0.25 + climb * 0.08, 0.25, 0.7), rate: 1.12, gap: 0.4 }); if (!this.dry && over) p.splash(at.x, at.y, clamp(climb * 0.4, 0.4, 2)); this.dry = true; if (wash > 0.3 && feet < 2.2) { this.spill += dt * wash; if (this.spill > 0.07) { this.spill = 0; const a = Math.random() * 6.28; p.splash(at.x + Math.cos(a) * 0.9, at.y + Math.sin(a) * 0.9, 0.5 * wash, Math.cos(a) * 3, Math.sin(a) * 3); } } }
    p.update(this.renderer, this.camera, dt, at, wash);
    this.fall -= dt * (inside ? 0.6 + speed * 0.3 : 0); if (this.fall < 0) { this.fall = 1.4; if (p.drops[this.drop % p.drops.length].z < 9) return; const d = p.drops[this.drop++ % p.drops.length], a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 0.85; d.set(Math.cos(a) * r * 10, Math.sin(a) * r * 6.5, -6); }
  }
  private spill = 0; private dry = true; private fall = 1; private drop = 0; private w2 = new THREE.Matrix4(); private w2v = new THREE.Vector3(); private warm = new THREE.Color(1, 0.62, 0.2);
  /** Where a place is now. The Needle goes where you leave it. */
  private where(id: PlaceId, out: THREE.Vector3) { const s = id === "needle" ? this.sites.get(id) : null; return s ? out.copy(s.root.position) : out.set(...PLACES[id].at); }

  // ---- the Needle: climb in, fly it, step out anywhere ----
  private ride: { t: number; from: THREE.Vector3; turn: THREE.Quaternion } | null = null; private piloting = false; private flown = false; /** how much of the camera's arm is free, 0 to 1 */ private room = 1; private stalled = 0; private brisk = 0; private before = 0; private mean = 0.016; private fixed = false; private raised = false; private wait = 10; private hull = new THREE.Quaternion(); private engines: Thrusters | null = null; private offered: string | null = null; private static BACK = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
  /** Made at the start, like every lamp: one more light in the scene rebuilds every material, which froze the picture for half a second. */
  private makeEngines() { const n = this.sites.get("needle"); if (!n) return; const on = ["NZ_l", "NZ_r"].map((k) => n.points.get(k)).filter((o) => o !== undefined); this.engines = new Thrusters(on.map((o) => ({ on: o, at: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0), size: 0.42, length: 7 })), this.tier.name === "low" ? 1600 : 4000); this.scene.add(this.engines.group); }
  private offer(act: string | null) { if (act !== this.offered) { this.offered = act; this.tell.act(act); } }
  /** The F key, or its button on a phone. */
  use() {
    const n = this.sites.get("needle"); if (!n || this.ride || this.opening > 0.12) return; const f = this.flight; if (this.piloting) { this.leave(n); return; } if (f.at.distanceTo(n.root.position) > REACH) return;
    this.auto = null; this.sound?.play("board"); this.ride = { t: 0, from: f.at.clone(), turn: f.look.clone() }; f.solids = f.solids.filter((s) => !n.solids.includes(s)); f.velocity.set(0, 0, 0);
  }
  /** He drifts over the rim and down into the seat, turning to face forward. */
  private climb(dt: number) {
    const r = this.ride!, n = this.sites.get("needle")!, f = this.flight, seat = n.point("SEAT", new THREE.Vector3()), up = new THREE.Vector3(0, 1, 0).applyQuaternion(n.root.quaternion); r.t = Math.min(1, r.t + dt / (this.calm ? 0.4 : 2.2)); const k = ease(r.t);
    f.at.lerpVectors(r.from, seat, k).addScaledVector(up, Math.sin(Math.PI * Math.min(1, k * 1.02)) * 2.4 * (1 - k * 0.4)); this.hull.copy(n.root.quaternion).multiply(World.BACK); f.look.copy(r.turn).slerp(this.hull, k); this.e.setFromQuaternion(f.look); f.yaw = this.e.y; f.pitch = this.e.x; this.flyer.seated = k > 0.6;
    if (r.t >= 1) { this.sound?.play("shut"); this.sound?.play("ignite"); this.ride = null; this.piloting = this.flown = true; f.at.copy(n.root.position); f.craft = SHIP; f.body.copy(this.hull); f.heading.copy(this.hull); f.roll = 0; this.pipe.taa.carry = n.root; this.pipe.taa.radius = 11; this.pipe.taa.cut(); }
  }
  /** While you fly it: the ship follows the flight and he sits in it. */
  private sail(dt: number, boost: boolean) {
    const n = this.sites.get("needle"); if (!n || !this.engines) return; const f = this.flight;
    if (this.piloting) {
      const turn = this.q.copy(f.look).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), this.calm ? 0 : f.roll * 1.3 + clamp(this.turning.x * 0.35, -0.6, 0.6))); f.heading.copy(turn); this.hull.copy(f.body); n.root.position.copy(f.at); n.root.quaternion.copy(this.hull).multiply(World.BACK); n.moved(); this.wakes.get("needle")!.from.value.copy(f.at);
      const g = this.flyer.group; g.quaternion.copy(this.hull); n.point("SEAT", g.position).add(this.v.set(0, 0.2, 0).applyQuaternion(this.hull)); g.updateMatrixWorld(true);
    }
    // After the ship has moved, or the flames would hang where the engines were a frame ago.
    this.engines.power.fill(this.piloting ? (this.steer.z > 0 ? (boost ? 1 : 0.62) : 0.06) : 0); this.engines.update(dt, this.time, f.velocity); const lamp = this.engines.light; lamp.distance = 60; if (!this.piloting) { lamp.position.copy(n.root.position).add(this.v.set(-9, 5, 13)); lamp.intensity = 420; } // parked, its lamp shines on the side you first see
  }
  private leave(n: Site) {
    const f = this.flight; this.sound?.play("leave"); this.piloting = false; this.flyer.seated = false; f.craft = SUIT; const seat = n.point("SEAT", new THREE.Vector3()); let free = -1; for (const [x, y, z] of [[0, 3.6, 0], [0, -3.8, 0], [0, 2, -7], [6, 1, 0], [-6, 1, 0], [0, 3, 12]]) { this.w.set(x, y, z).applyQuaternion(this.hull).add(seat); const way = this.v.subVectors(this.w, seat), far = way.length(), room = f.reach(seat, way.divideScalar(far), far, 0) < far ? 0 : f.room(this.w, 2, true); if (room > free) { free = room; f.at.copy(this.w); } if (room > 1.3) break; } // out on whichever side is open
    f.velocity.multiplyScalar(0.1); n.moved(); f.solids.push(...n.solids); f.body.copy(f.look); this.pipe.taa.carry = this.flyer.group; this.pipe.taa.radius = 1.7; this.pipe.taa.cut();
  }
  /** Puts the Needle back where it was found. */
  private park() { const n = this.sites.get("needle"); if (!n) return; if (this.ride) { this.ride = null; this.flight.solids.push(...n.solids); this.flyer.seated = false; } if (this.piloting) this.leave(n); if (this.flown) { this.flown = false; setPlace(n.root, "needle"); n.moved(); } }

  /** For tests and tuning: where the flyer is, and how the world is doing. */
  get state() { const v = this.flight.at.clone().project(this.camera); return { middle: [v.x, v.y], arm: this.arm, zoom: this.zoom, sky: this.skyNow, tier: this.tier.name, piloting: this.piloting, at: this.flight.at.toArray() as [number, number, number], speed: this.flight.speed, look: [this.flight.yaw, this.flight.pitch], ratio: this.ratio, triangles: this.renderer.info.render.triangles, calls: this.renderer.info.render.calls, top: FLIGHT.boost, awake: [...this.seen], /** meters to the nearest surface */ clear: this.flight.clear, /** the Needle can be bumped into: always, except while he is in it */ hard: this.sites.get("needle")?.solids.every((x) => this.flight.solids.includes(x)) ?? false, /** where he is in the Leviathan's own space */ ship: this.sites.get("leviathan")?.root.worldToLocal(this.flight.at.clone()).toArray() ?? [0, 0, 0], /** whether every place is solid to the triangle yet */ firm: PLACE_IDS.every((id) => id === "hole" || !!this.sites.get(id)?.firm), /** lowest and highest point of the pool */ water: this.pool ? this.pool.range(this.renderer).slice(0, 2) : null }; }
  place(at: [number, number, number], yaw: number, pitch: number) { this.opening = 0; this.auto = null; this.park(); const f = this.flight; f.at.set(...at); f.velocity.set(0, 0, 0); f.yaw = yaw; f.pitch = pitch; f.look.setFromEuler(this.e.set(pitch, yaw, 0)); this.gaze.copy(f.look); this.eye.set(1e9, 0, 0); this.pipe.taa.cut(); }

  /** For tests: puts him at a point of the Leviathan's own space, looking at another. */
  inShip(at: [number, number, number], to: [number, number, number]) { const m = this.sites.get("leviathan")!.root.matrixWorld, p = new THREE.Vector3(...at).applyMatrix4(m), d = new THREE.Vector3(...to).applyMatrix4(m).sub(p).normalize(); this.place([p.x, p.y, p.z], Math.atan2(-d.x, -d.z), Math.asin(d.y)); }

  dispose() { this.dead = true; this.sound?.hush(); this.stop.abort(); cancelAnimationFrame(this.frame); if (document.pointerLockElement === this.canvas) document.exitPointerLock(); this.flyer?.jets?.dispose(); this.engines?.dispose(); this.pool?.dispose(); this.pipe?.dispose(); this.renderer.dispose(); setTimeout(() => { if (!this.canvas.isConnected) this.renderer.forceContextLoss(); }, 0); } // gives back models and textures at once
}
