import * as THREE from "three";
import type { Flight, Steer } from "./flight";
import { Thrusters, type Nozzle } from "./thrusters";

const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp, SIZE = 0.59; // the model is 3.2 units tall; a person is 1.9 m
const D = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).normalize();
type Limb = "armL" | "foreL" | "armR" | "foreR" | "legL" | "shinL" | "legR" | "shinR";
/** Which way each limb points, in the astronaut's own space: +Z is where he looks, +X his left. Limbs left out keep their floating pose. */
const mirror = (arm: THREE.Vector3, fore: THREE.Vector3, leg: THREE.Vector3, shin: THREE.Vector3): Record<Limb, THREE.Vector3> => { const m = (v: THREE.Vector3) => new THREE.Vector3(-v.x, v.y, v.z); return { armL: arm, foreL: fore, legL: leg, shinL: shin, armR: m(arm), foreR: m(fore), legR: m(leg), shinR: m(shin) }; };
const POSES = {
  fly: mirror(D(0.62, -0.75, 0.05), D(0.35, -0.9, 0.18), D(0.16, -1, -0.12), D(0.06, -1, -0.34)),
  boost: mirror(D(0.55, -0.8, -0.32), D(0.22, -0.95, -0.4), D(0.1, -1, -0.06), D(0.03, -1, -0.14)),
  brake: mirror(D(0.7, -0.15, 0.7), D(0.12, 0.12, 1), D(0.22, -0.8, 0.5), D(0.1, -1, -0.1)),
  rise: mirror(D(0.75, -0.65, 0.1), D(0.4, -0.95, 0.12), D(0.14, -1, 0), D(0.05, -1, 0)),
  sink: mirror(D(0.8, 0.55, 0.15), D(0.4, 0.9, 0.2), D(0.24, -0.6, 0.62), D(0.12, -0.9, -0.55)),
};
type Pose = keyof typeof POSES;

/** The astronaut you fly: his body, his poses, and which jets fire for what you ask. */
export class Flyer {
  readonly group = new THREE.Group(); private lean = new THREE.Group(); private inner = new THREE.Group(); private head = new THREE.Group(); jets: Thrusters | null = null;
  private limbs = new Map<Limb, { bone: THREE.Object3D; rest: THREE.Quaternion; world: THREE.Quaternion; dir: THREE.Vector3; aim: THREE.Vector3 }>(); private weight: Record<Pose, number> = { fly: 0, boost: 0, brake: 0, rise: 0, sink: 0 }; private names: string[] = []; private puff = 2; private body = new THREE.Quaternion(); private seat = 0; wave = 0; seated = false;
  private q = new THREE.Quaternion(); private p = new THREE.Quaternion(); private e = new THREE.Euler(); private v = new THREE.Vector3(); private bones: Record<string, THREE.Object3D> = {}; private hits = 0; private was = new THREE.Vector2();

  constructor(a: { scene: THREE.Object3D; get: (n: string) => THREE.Object3D }) {
    this.group.add(this.lean); this.lean.add(this.inner); this.inner.add(a.scene); this.inner.scale.setScalar(SIZE); this.inner.rotation.y = Math.PI; this.inner.position.y = -0.2; this.group.updateMatrixWorld(true);
    const h = a.get("head"); this.head.position.set(0, 0.1, 0); this.inner.add(this.head); this.head.updateMatrixWorld(true); this.head.attach(h);
    const base = this.inner.getWorldQuaternion(new THREE.Quaternion()).invert();
    a.scene.traverse((o) => { if (!(o instanceof THREE.Bone)) return; this.bones[o.name] = o; const world = o.getWorldQuaternion(new THREE.Quaternion()).premultiply(base); if (/^(arm|fore|leg|shin)[LR]$/.test(o.name)) { const dir = new THREE.Vector3(0, 1, 0).applyQuaternion(world); this.limbs.set(o.name as Limb, { bone: o, rest: o.quaternion.clone(), world, dir, aim: dir.clone() }); } });
  }
  /** Fits the jet pack, palms and boots onto the resting body, then moves each with its bone. */
  wear(kit: THREE.Object3D, dress: (o: THREE.Mesh) => void, count: number) {
    this.inner.add(kit); this.group.updateMatrixWorld(true); const on: Record<string, string> = { pack: "chest", bootl: "shinL", bootr: "shinR", palml: "foreL", palmr: "foreR" }, nozzles: Nozzle[] = [], all: THREE.Object3D[] = []; kit.traverse((o) => all.push(o));
    for (const o of all) {
      if (o instanceof THREE.Mesh) { dress(o); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; }
      const nozzle = o.name.match(/^NZ_(.*)$/)?.[1], bone = on[o.name] ?? (nozzle ? (on[nozzle] ?? "chest") : undefined); if (bone) this.bones[bone]?.attach(o);
      if (nozzle) { const palm = nozzle.startsWith("palm"), side = /^[ud][lr]$/.test(nozzle), size = ((o.userData.size as number | undefined) ?? 0.1) * SIZE * 0.5; nozzles.push({ on: o, at: new THREE.Vector3(), dir: new THREE.Vector3(0, -1, 0), size: Math.max(size, 0.012), length: palm ? 0.5 : side ? 0.35 : 1.15 }); this.names.push(nozzle); }
    }
    this.jets = new Thrusters(nozzles, count);
  }
  private fire(name: string, power: number) { const i = this.names.indexOf(name); if (i >= 0 && this.jets) this.jets.power[i] = Math.max(this.jets.power[i], power); }

  update(dt: number, t: number, f: Flight, s: Steer, turn: THREE.Vector2, calm: boolean) {
    const speed = f.speed, boost = s.boost && s.z > 0 && speed > 26, k = this.weight, to: Record<Pose, number> = { fly: s.z > 0 && !boost ? 1 : 0, boost: boost ? 1 : 0, brake: s.z < 0 ? 1 : 0, rise: s.y > 0 && s.z <= 0 ? 1 : 0, sink: s.y < 0 && s.z <= 0 ? 1 : 0 };
    for (const n of Object.keys(k) as Pose[]) k[n] = damp(k[n], this.seated ? 0 : to[n], 4.2, dt); this.seat = damp(this.seat, this.seated ? 1 : 0, 5, dt);
    // The head turns first and the body follows.
    this.body.slerp(f.look, 1 - Math.exp(-dt * 6)); this.group.position.copy(f.at); this.group.quaternion.copy(this.body); const m = calm ? 0.3 : 1;
    const lean = (0.61 * k.fly + 1.19 * k.boost - 0.26 * k.brake) * m; this.lean.rotation.x = damp(this.lean.rotation.x, -lean + Math.sin(t * 0.31) * 0.05 * m, 5, dt); this.lean.rotation.z = damp(this.lean.rotation.z, f.roll * 0.8 - s.x * 0.24 * m + Math.sin(t * 0.23) * 0.04 * m, 5, dt); this.lean.rotation.y = damp(this.lean.rotation.y, -s.x * 0.3 * m, 4, dt);
    this.inner.position.y = -0.2 + Math.sin(t * 0.7) * 0.03 * m * (1 - this.seat);
    this.q.copy(this.body).invert().multiply(f.look); this.e.setFromQuaternion(this.q, "YXZ"); this.head.rotation.set(clamp(-this.e.x * 0.9 - lean * 0.62, -0.95, 0.6) + Math.sin(t * 0.4) * 0.03, clamp(this.e.y * 1.2, -0.7, 0.7) + Math.sin(t * 0.27) * 0.04, 0);
    // limbs: a floating rest, pulled toward the pose of what he is doing
    const total = Math.min(1, k.fly + k.boost + k.brake + k.rise + k.sink), parts = [...this.limbs]; this.wave = Math.max(0, this.wave - dt / 2.6); const lift = Math.sin(Math.PI * this.wave) || 0;
    for (const [n, l] of parts) {
      const i = "armL foreL armR foreR legL shinL legR shinR".split(" ").indexOf(n), sway = 0.09 * m * (1 - total * 0.75), a = l.aim.copy(l.dir).multiplyScalar(1 - total + 1e-3); for (const p of Object.keys(k) as Pose[]) a.addScaledVector(POSES[p][n], k[p]);
      if (this.seat > 0.01) a.lerp(n.startsWith("leg") ? this.v.set(0.12 * Math.sign(l.dir.x), -0.25, 1) : n.startsWith("shin") ? this.v.set(0, -1, 0.15) : this.v.set(0.35 * Math.sign(l.dir.x), -0.5, 0.75), this.seat);
      if (n === "armL") a.y += lift * 1.5; if (n === "foreL") { a.y += lift * 1.8; a.x += lift * Math.sin(t * 11) * 0.7; }
      a.x += Math.sin(t * 0.61 + i * 1.9) * sway; a.z += Math.sin(t * 0.47 + i * 2.7) * sway; a.normalize();
      const world = this.q.setFromUnitVectors(l.dir, a).multiply(l.world), parent = n.startsWith("fore") ? this.limbs.get(n.replace("fore", "arm") as Limb) : n.startsWith("shin") ? this.limbs.get(n.replace("shin", "leg") as Limb) : undefined;
      // Upper limbs come before lower ones in the skeleton, so a parent's new turn is known here.
      if (parent) { const up = this.p.setFromUnitVectors(parent.dir, parent.aim).multiply(parent.world).invert(); l.bone.quaternion.copy(up.multiply(world)); } else l.bone.quaternion.copy(this.p.copy(l.world).invert().premultiply(l.rest).multiply(world));
    }
    this.group.updateMatrixWorld(true); if (!this.jets) return;
    const P = this.jets.power.fill(0); if (!this.seated) {
      if (s.z > 0) { this.fire("packl", boost ? 1 : 0.7); this.fire("packr", boost ? 1 : 0.7); this.fire("bootl", boost ? 1 : 0.4); this.fire("bootr", boost ? 1 : 0.4); if (boost) { this.fire("palml", 0.6); this.fire("palmr", 0.6); } }
      if (s.z < 0) { this.fire("palml", 1); this.fire("palmr", 1); } if (s.y > 0) { this.fire("bootl", 1); this.fire("bootr", 1); this.fire("packl", 0.5); this.fire("packr", 0.5); } if (s.y < 0) { this.fire("ul", 1); this.fire("ur", 1); }
      if (s.x > 0) { this.fire("ul", 1); this.fire("dl", 1); this.fire("palml", 0.5); } if (s.x < 0) { this.fire("ur", 1); this.fire("dr", 1); this.fire("palmr", 0.5); }
      if (Math.abs(turn.x - this.was.x) > 0.5) { this.fire(turn.x > 0 ? "ur" : "ul", 0.8); this.fire(turn.x > 0 ? "dl" : "dr", 0.8); } this.was.lerp(turn, 0.3);
      this.puff -= dt; if (this.puff < 0) { if (this.puff < -0.12) this.puff = 3 + Math.random() * 3; else this.fire(["ul", "ur", "dl", "dr"][this.hits++ % 4], 0.7); }
      for (let i = 0; i < P.length; i++) P[i] *= 0.92 + 0.08 * Math.sin(t * 47 + i * 9);
    }
    this.jets.update(dt, t, f.velocity);
  }
}
