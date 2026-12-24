import * as THREE from "three";
import type { Flight } from "./flight";
import { gap, rough, settle, shape, solid, type Solid } from "./solid";
import type { Sets } from "./models";

type Body = { at: THREE.Vector3; q: THREE.Quaternion; scale: THREE.Vector3; velocity: THREE.Vector3; spin: THREE.Vector3; r: number; mass: number; matrix: THREE.Matrix4; solids: Extract<Solid, { kind: "mesh" }>[]; near: Solid[]; seen: THREE.Vector3; draw: [THREE.InstancedMesh, number][] };
const FASTEST = 9, AWAKE = 80, JET = 7; // m/s, meters round him in which things move, meters his exhaust reaches

/** Things adrift in the ship: crates, tools, a helmet. They bump into walls, each other and him, and his jets blow them about. */
export class Drifting {
  readonly bodies: Body[] = []; readonly group = new THREE.Group(); private n = new THREE.Vector3(); private v = new THREE.Vector3(); private w = new THREE.Vector3(); private q = new THREE.Quaternion(); private odd = 0;
  constructor(file: THREE.Object3D, sets: Sets["sets"], root: THREE.Object3D, dress: (slot: string) => THREE.Material) {
    root.updateMatrixWorld(true); let seed = 77; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
    for (const set of sets) {
      const o = file.getObjectByName(`${set.node}_LOD0`); if (!o) continue; o.removeFromParent(); o.updateMatrixWorld(true); const parts: THREE.Mesh[] = [], count = set.m.length / 10; o.traverse((c) => { if (c instanceof THREE.Mesh) parts.push(c); });
      // Packing gives a mesh its own offset and scale; `own` undoes it, so a body turns about its middle.
      const drawn = parts.map((c) => { const g = c.geometry.clone(); const p = g.getAttribute("position"), f = new Float32Array(p.count * 3);  for (let i = 0; i < p.count; i++) this.w.fromBufferAttribute(p, i).applyMatrix4(c.matrixWorld).toArray(f, i * 3); g.setAttribute("position", new THREE.BufferAttribute(f, 3)); g.computeBoundingSphere(); const m = new THREE.InstancedMesh(g, dress((c.material as THREE.Material).name), count); m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m; });
      for (let i = 0; i < count; i++) {
        const m = set.m.slice(i * 10, i * 10 + 10), b: Body = { at: new THREE.Vector3(m[0], m[1], m[2]).applyMatrix4(root.matrixWorld), q: root.getWorldQuaternion(new THREE.Quaternion()).multiply(new THREE.Quaternion(m[3], m[4], m[5], m[6])), scale: new THREE.Vector3(m[7], m[8], m[9]), velocity: new THREE.Vector3(r(), r(), r()).multiplyScalar(0.08), spin: new THREE.Vector3(r(), r(), r()).multiplyScalar(0.3), r: 0, mass: 1, matrix: new THREE.Matrix4(), solids: [], near: [], seen: new THREE.Vector3(1e9, 0, 0), draw: drawn.map((d) => [d, i]) };
        b.r = Math.max(...drawn.map((d) => d.geometry.boundingSphere!.center.length() + d.geometry.boundingSphere!.radius)) * Math.max(...b.scale.toArray()); b.mass = THREE.MathUtils.clamp(260 * b.r ** 3, 2, 140); b.matrix.compose(b.at, b.q, b.scale);
        const loose = { mass: b.mass, velocity: b.velocity, shove: (push: THREE.Vector3, kick: THREE.Vector3, at: THREE.Vector3) => { b.at.add(push); b.velocity.add(kick).clampLength(0, FASTEST); b.spin.add(this.v.subVectors(b.at, at).cross(kick).multiplyScalar(0.5 / Math.max(b.r, 0.15))).clampLength(0, 5); this.show(b); } };
        b.solids = drawn.map((d) => solid(shape(d.geometry), b.matrix, { loose, small: true })); this.bodies.push(b); this.show(b);
      }
    }
  }
  /** Told when two things knock together, or one meets a wall: where, and how fast in m/s. */
  heard: ((at: THREE.Vector3, hard: number) => void) | null = null;
  get solids(): Solid[] { return this.bodies.flatMap((b) => b.solids); }
  private show(b: Body) { b.matrix.compose(b.at, b.q, b.scale); for (const [m, i] of b.draw) { m.setMatrixAt(i, b.matrix); m.instanceMatrix.needsUpdate = true; } for (const s of b.solids) settle(s); }

  /** `jet` is how hard he pushes ahead, 0 to 1: his exhaust goes the other way. */
  update(dt: number, him: Flight, jet: number) {
    this.odd++; this.bodies.forEach((b, i) => {
      const far = b.at.distanceTo(him.at); if (far > AWAKE) return;
      if (jet > 0.05 && far < JET && far > 0.5) { this.w.set(0, 0, 1).applyQuaternion(him.look); this.v.subVectors(b.at, him.at).divideScalar(far); const k = (this.v.dot(this.w) - 0.75) * 4; if (k > 0) { b.velocity.addScaledVector(this.v, (dt * jet * Math.min(k, 1) * (1 - far / JET) * 90) / Math.sqrt(b.mass)); b.spin.addScaledVector(this.w.cross(this.v), dt * jet * 3); } }
      const speed = b.velocity.clampLength(0, FASTEST).length(), hops = Math.max(1, Math.ceil((speed * dt) / (b.r * 0.4)));
      for (let h = 0; h < hops; h++) { b.at.addScaledVector(b.velocity, dt / hops); if (speed > 0.25 || (this.odd + i) % 4 === 0) this.bounce(b, him.solids); } // slow ones look round every fourth frame
      const w = b.spin.length(); if (w > 1e-4) b.q.premultiply(this.q.setFromAxisAngle(this.v.copy(b.spin).divideScalar(w), w * dt)).normalize();
      const calm = Math.exp(-dt * (speed > 0.2 ? 0.22 : 0)); b.velocity.multiplyScalar(calm); if (w > 0.25) b.spin.multiplyScalar(Math.exp(-dt * 0.15)); this.show(b);
      for (let k = i + 1; k < this.bodies.length; k++) { const c = this.bodies[k], room = (b.r + c.r) * 0.75, d = this.n.subVectors(b.at, c.at).length(); if (d >= room || d < 1e-4) continue; this.n.divideScalar(d); const share = c.mass / (b.mass + c.mass); b.at.addScaledVector(this.n, (room - d) * share); c.at.addScaledVector(this.n, (d - room) * (1 - share)); const into = this.v.subVectors(b.velocity, c.velocity).dot(this.n); if (into < -0.3) this.heard?.(b.at, -into); if (into < 0) { b.velocity.addScaledVector(this.n, -into * 1.5 * share); c.velocity.addScaledVector(this.n, into * 1.5 * (1 - share)); } }
    });
  }
  private bounce(b: Body, all: Solid[]) {
    if (b.seen.distanceTo(b.at) > 1.5) { b.seen.copy(b.at); b.near = all.filter((s) => !s.loose && rough(s, b.at) < b.r + 2); } const r = b.r * 0.7; // a crate's corners reach further than its sides
    for (const s of b.near) { const over = r - gap(s, b.at, r, this.n); if (!(over > 0)) continue; b.at.addScaledVector(this.n, over); const into = b.velocity.dot(this.n); if (into < -0.3) this.heard?.(b.at, -into); if (into < 0) { b.velocity.addScaledVector(this.n, -into * 1.45); b.spin.add(this.v.copy(this.n).cross(b.velocity).multiplyScalar(0.4 / Math.max(b.r, 0.15))).clampLength(0, 5); } }
  }
}
