import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { settle, shape, solid, type Solid } from "./solid";
import type { Materials, Wake } from "./materials";

export type Pivot = { o: THREE.Object3D; rest: THREE.Vector3; turn: THREE.Quaternion; axis: THREE.Vector3; slides: boolean; open: number; time: number; now: number; to: number };
/** Slots he passes through. */
const SOFT = /^(film|leaf|litter|water)$/;
const WHOLE = ["gate", "ship", "relay"];
type Lod = { levels: THREE.Object3D[]; limits: number[]; middle: THREE.Vector3; radius: number };
export type Sets = { kit: string; sets: { node: string; group: string; m: number[] }[] };
const AXES: Record<string, THREE.Vector3> = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

export class Loader {
  private gltf: GLTFLoader; constructor(manager: THREE.LoadingManager) { this.gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder); }
  async scene(file: string) { return (await this.gltf.loadAsync(`/space/${file}.glb`)).scene; }
  async sets(file: string): Promise<Sets> { const r = await fetch(`/space/${file}.json`); if (!r.ok) throw new Error(`${file}.json: ${r.status}`); const data = (await r.json()) as Sets; for (const s of data.sets) s.node = s.node.replace(/_LOD\d$/, ""); return data; } // a part is named with or without its level
}

/** One place in the world: its meshes by level of detail, the points its files name (lights, jets, colliders, triggers), and its moving parts. */
export class Site {
  readonly root = new THREE.Group(); readonly points = new Map<string, THREE.Object3D>(); solids: Solid[] = []; readonly pivots = new Map<string, Pivot>(); private lods = new Map<string, Lod>(); private v = new THREE.Vector3(); private q = new THREE.Quaternion();
  constructor(readonly id: string, private materials: Materials, readonly wake: Wake) {}

  /** Adds a file's contents. `limits` are the distances in meters at which a part steps down a level. */
  add(scene: THREE.Object3D, limits: number[], shadows = true, skin: string = this.id) {
    this.root.add(scene); this.root.updateMatrixWorld(true); if (!this.lods.size) this.first.copy(this.root.matrixWorld);
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        const slot = o.name.startsWith("litter") ? "litter" : (o.material as THREE.Material).name; o.material = this.materials.get(skin, slot, this.wake); o.castShadow = shadows && !["glass", "film", "water", "lampgold", "lampice", "void"].includes(slot); o.receiveShadow = true;
        if (slot === "leaf") o.customDepthMaterial = undefined; if (slot === "glass" || slot === "film") o.renderOrder = 5;
      }
      const part = o.name.match(/^(.*)_LOD(\d)$/); if (part) { const l = this.lods.get(part[1]) ?? { levels: [], limits, middle: new THREE.Vector3(), radius: 0 }; l.levels[+part[2]] = o; const b = new THREE.Box3().setFromObject(o); if (l.radius === 0) { b.getCenter(l.middle); l.radius = b.getSize(this.v).length() / 2; } this.lods.set(part[1], l); }
      if (/^(LT|NZ|TR|VL|SEAT)/.test(o.name)) this.points.set(o.name, o);
      if (o.name.startsWith("PV_")) { const e = o.userData as { axis?: string; move?: string; open?: number; time?: number }; this.pivots.set(o.name, { o, rest: o.position.clone(), turn: o.quaternion.clone(), axis: AXES[(e.axis ?? "x").replace("-", "")] ?? AXES.x, slides: e.move === "slide", open: (e.open ?? 0) * ((e.axis ?? "").startsWith("-") ? -1 : 1), time: e.time ?? 1, now: 0, to: 0 }); }
      const size = new THREE.Vector3(), at = new THREE.Vector3(), turn = new THREE.Quaternion();
      if (o.name.startsWith("CB_")) { o.matrixWorld.decompose(at, turn, size); const matrix = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)); this.solids.push({ kind: "box", half: size.clone(), matrix, inverse: matrix.clone().invert() }); }
      else if (o.name.startsWith("CS_")) { o.matrixWorld.decompose(at, turn, size); this.solids.push({ kind: "sphere", at: at.clone(), radius: size.x }); }
      else if (o.name.startsWith("CC_")) { o.matrixWorld.decompose(at, turn, size); const matrix = new THREE.Matrix4().compose(at, turn, new THREE.Vector3(1, 1, 1)); this.solids.push({ kind: "box", half: new THREE.Vector3(size.x * 0.85, size.y, size.x * 0.85), matrix, inverse: matrix.clone().invert() }); }
    });
    return this;
  }
  /** Adds a file whose repeated parts (blocks, stones, trees) are placed by a list. Returns the rest of the file, already added. */
  scatter(scene: THREE.Object3D, data: Sets, limits: number[], own: Record<string, number[]> = {}) {
    const kinds = new Set(data.sets.map((s) => s.node)), stock = new Map<string, THREE.Object3D[]>(); scene.updateMatrixWorld(true); const all: THREE.Object3D[] = []; scene.traverse((o) => all.push(o));
    for (const o of all) { const k = o.name.match(/^(.*)_LOD(\d)$/); if (k && kinds.has(k[1])) { (stock.get(k[1]) ?? stock.set(k[1], []).get(k[1])!)[+k[2]] = o; o.removeFromParent(); } }
    this.add(scene, limits); let n = 0;
    for (const s of data.sets) for (let i = 0; i < s.m.length; i += 10, n++) { const g = new THREE.Group(), m = s.m; g.position.set(m[i], m[i + 1], m[i + 2]); g.quaternion.set(m[i + 3], m[i + 4], m[i + 5], m[i + 6]); g.scale.set(m[i + 7], m[i + 8], m[i + 9]); stock.get(s.node)?.forEach((o, k) => { const c = o.clone(); c.name = `${s.node}${n}_LOD${k}`; g.add(c); }); this.add(g, own[s.node] ?? limits); }
  }
  /** Shows each part at the level its distance asks for. A finer level that has not arrived yet is stood in for by the next one down. */
  detail(eye: THREE.Vector3) {
    // Far off, one simple shape stands for the whole place, and the parts it is made of rest. The film has no far shape.
    const whole = WHOLE.map((n) => this.lods.get(n)).find((l) => l), parts = [...this.lods].some(([n]) => !WHOLE.includes(n) && n !== "film"), simple = !!whole && (!parts || eye.distanceTo(whole.middle) - whole.radius > whole.limits[whole.limits.length - 1]);
    for (const [name, l] of this.lods) {
      if (whole && name !== "film" && simple !== (l === whole)) { for (const o of l.levels) if (o) o.visible = false; continue; }
      const far = Math.max(0, eye.distanceTo(l.middle) - l.radius); let want = 0; while (want < l.limits.length && far > l.limits[want]) want++;
      let show = -1; for (let i = want; i < 4 && show < 0; i++) if (l.levels[i]) show = i; for (let i = want; i >= 0 && show < 0; i--) if (l.levels[i]) show = i; l.levels.forEach((o, i) => { o.visible = i === show; });
    }
  }
  firm = false; private done = new Set<THREE.Object3D>(); private live: Extract<Solid, { kind: "mesh" }>[] = [];
  /** What you see is what you touch: every drawn surface becomes solid, in place of the rough boxes that stood in for it. Works a little each frame. */
  async harden() {
    const all: THREE.Mesh[] = [], solids = this.done.size ? this.solids : []; this.root.updateMatrixWorld(true);
    this.root.traverse((o) => { if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o instanceof THREE.BatchedMesh || o.userData.soft || this.done.has(o)) return; let level = "", moves = this.id === "needle"; for (let p: THREE.Object3D | null = o; p && p !== this.root; p = p.parent) { level ||= p.name.match(/_LOD(\d)/)?.[1] ?? ""; moves ||= p.name.startsWith("PV_"); } if ((level && level !== "0") || SOFT.test((o.material as THREE.Material).name) || /^(litter|skin|pool|film)/.test(o.name)) return; o.userData.moves = moves; all.push(o); });
    let t = performance.now(); for (const o of all) { this.done.add(o); const s = solid(shape(o.geometry), o.matrixWorld); solids.push(s); if (o.userData.moves) this.live.push(s); if (performance.now() - t > 5) { await new Promise((d) => setTimeout(d, 12)); t = performance.now(); } }
    this.solids = solids; this.firm = true;
  }
  /** After the whole place has moved: brings along what was worked out in world space. */
  private home: { root: THREE.Matrix4; middles: Map<Lod, THREE.Vector3>; } | null = null;
  moved() {
    const inv = this.first.clone().invert(); this.home ??= { root: inv, middles: new Map([...this.lods.values()].map((l) => [l, l.middle.clone().applyMatrix4(inv)])) };
    this.root.updateMatrixWorld(true); const m = this.root.matrixWorld; for (const [l, at] of this.home.middles) l.middle.copy(at).applyMatrix4(m); for (const s of this.live) settle(s);
  }
  private first = new THREE.Matrix4();
  reflect(env: THREE.Texture, strength: number) { this.materials.reflect(this.id, env, strength); }
  open(name: string, amount: number) { const p = this.pivots.get(name); if (p) p.to = amount; }
  move(dt: number) { for (const s of this.live) settle(s); for (const p of this.pivots.values()) { if (p.now === p.to) continue; const s = dt / p.time; p.now = p.to > p.now ? Math.min(p.to, p.now + s) : Math.max(p.to, p.now - s); const k = p.now * p.now * (3 - 2 * p.now); if (p.slides) p.o.position.copy(p.rest).add(this.v.copy(p.axis).applyQuaternion(p.turn).multiplyScalar(p.open * k)); else p.o.quaternion.copy(p.turn).multiply(this.q.setFromAxisAngle(p.axis, THREE.MathUtils.degToRad(p.open * k))); } }
  point(name: string, out = new THREE.Vector3()) { const o = this.points.get(name); return o ? out.setFromMatrixPosition(o.matrixWorld) : out.copy(this.root.position); }
  /** Whether a point is inside a named trigger sphere. */
  inside(name: string, at: THREE.Vector3) { const o = this.points.get(name); return !!o && this.v.setFromMatrixPosition(o.matrixWorld).distanceTo(at) < o.getWorldScale(new THREE.Vector3()).x; }
}

/** A mesh's shape with its packing undone, in the space of its file. */
export function plain(mesh: THREE.Mesh, into?: THREE.Object3D) {
  mesh.updateWorldMatrix(true, false); const g = new THREE.BufferGeometry(), src = mesh.geometry, m = into ? new THREE.Matrix4().copy(into.matrixWorld).invert().multiply(mesh.matrixWorld) : mesh.matrixWorld;
  for (const [name, size] of [["position", 3], ["normal", 3], ["uv", 2], ["color", 4]] as const) { const a = src.getAttribute(name), out = new Float32Array(src.getAttribute("position").count * size).fill(1); if (a) for (let i = 0; i < a.count; i++) for (let k = 0; k < Math.min(size, a.itemSize); k++) out[i * size + k] = a.getComponent(i, k); g.setAttribute(name, new THREE.BufferAttribute(out, size)); }
  g.setIndex(src.index ? Array.from(src.index.array) : null); g.applyMatrix4(m); return g;
}

/** Thousands of small parts in one draw. Each is drawn only while it is big enough on screen to matter. */
export class Swarm {
  /** The parts big enough to bump into. */ readonly solids: Solid[] = [];
  readonly mesh: THREE.BatchedMesh; private at: Float32Array; private size: Float32Array; private cursor = 0; private seen: Uint8Array; private n: number; private m = new THREE.Matrix4();
  constructor(kit: THREE.Object3D, data: Sets, parent: THREE.Object3D, material: THREE.Material, private small: number, pick: (size: number) => boolean, shadows: boolean) {
    kit.updateMatrixWorld(true); const shapes = new Map<string, { g: THREE.BufferGeometry; r: number }>(); let verts = 0, index = 0;
    kit.traverse((o) => { const n = o.name.match(/^(.*)_LOD0$/)?.[1]; if (!n) return; o.traverse((c) => { if (c instanceof THREE.Mesh) { const g = plain(c); g.computeBoundingSphere(); shapes.set(n, { g, r: g.boundingSphere!.radius }); verts += g.getAttribute("position").count; index += g.index!.count; } }); });
    const used = data.sets.filter((s) => shapes.has(s.node)).map((s) => { const r = shapes.get(s.node)!.r * 2, m: number[] = []; for (let k = 0; k < s.m.length; k += 10) if (pick(r * Math.max(s.m[k + 7], s.m[k + 8], s.m[k + 9]))) m.push(...s.m.slice(k, k + 10)); return { ...s, m }; }); this.n = used.reduce((a, s) => a + s.m.length / 10, 0); this.at = new Float32Array(this.n * 3); this.size = new Float32Array(this.n); this.seen = new Uint8Array(this.n).fill(1);
    this.mesh = new THREE.BatchedMesh(Math.max(1, this.n), verts, index, material); this.mesh.castShadow = shadows; this.mesh.receiveShadow = true; this.mesh.sortObjects = false; const ids = new Map([...shapes].map(([k, s]) => [k, this.mesh.addGeometry(s.g)])); parent.updateMatrixWorld(true);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); let i = 0;
    for (const set of used) for (let k = 0; k < set.m.length; k += 10) { const id = this.mesh.addInstance(ids.get(set.node)!), a = set.m; p.set(a[k], a[k + 1], a[k + 2]); q.set(a[k + 3], a[k + 4], a[k + 5], a[k + 6]); s.set(a[k + 7], a[k + 8], a[k + 9]); this.mesh.setMatrixAt(id, this.m.compose(p, q, s)); if (shapes.get(set.node)!.r * 2 * Math.max(s.x, s.y, s.z) > 0.8) this.solids.push(solid(shape(shapes.get(set.node)!.g), this.m.clone().premultiply(parent.matrixWorld), { small: true })); p.applyMatrix4(parent.matrixWorld).toArray(this.at, i * 3); this.size[i++] = shapes.get(set.node)!.r * 2 * Math.max(s.x, s.y, s.z); }
    parent.add(this.mesh);
  }
  /** Looks at a share of the parts each frame, so thousands cost next to nothing. */
  cull(eye: THREE.Vector3, share = 0.12) { const n = Math.ceil(this.n * share); for (let k = 0; k < n; k++) { const i = (this.cursor = (this.cursor + 1) % this.n), dx = this.at[i * 3] - eye.x, dy = this.at[i * 3 + 1] - eye.y, dz = this.at[i * 3 + 2] - eye.z, on = this.size[i] ** 2 * this.small ** 2 > dx * dx + dy * dy + dz * dz ? 1 : 0; if (on !== this.seen[i]) { this.seen[i] = on; this.mesh.setVisibleAt(i, !!on); } } }
}
