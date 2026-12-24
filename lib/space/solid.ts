import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";

/** A mesh made ready for touching: its triangles in a search tree, in its own space. Copies share one. */
export type Shape = { tree: MeshBVH; middle: THREE.Vector3; radius: number };
/** Something that gives way when it is hit. `shove` moves it by `push` meters and changes its speed by `kick`; `at` is where it was touched. */
export type Loose = { mass: number; velocity: THREE.Vector3; shove: (push: THREE.Vector3, kick: THREE.Vector3, at: THREE.Vector3) => void };
type Extra = { /** gives way when hit */ loose?: Loose; /** brings `matrix` up to date, for things that move */ sync?: () => void; /** too small to slow the flight near it */ small?: boolean };
/** Something solid, in world space. Boxes may be turned; `inverse` takes a world point into the thing's own space. */
export type Solid = Extra & ({ kind: "sphere"; at: THREE.Vector3; radius: number } | { kind: "box"; half: THREE.Vector3; matrix: THREE.Matrix4; inverse: THREE.Matrix4 } | { kind: "mesh"; shape: Shape; matrix: THREE.Matrix4; inverse: THREE.Matrix4; at: THREE.Vector3; radius: number; /** smallest scale of the copy */ scale: number });

const clamp = THREE.MathUtils.clamp, local = new THREE.Vector3(), hit = { point: new THREE.Vector3(), distance: 0, faceIndex: 0 }, ray = new THREE.Ray(), from = new THREE.Vector3(), size = new THREE.Vector3();

export function box(center: THREE.Vector3, turn: THREE.Quaternion, half: THREE.Vector3): Solid { const matrix = new THREE.Matrix4().compose(center, turn, new THREE.Vector3(1, 1, 1)); return { kind: "box", half, matrix, inverse: matrix.clone().invert() }; }

const shapes = new WeakMap<THREE.BufferGeometry, Shape>();
/** The search tree sorts its own copy of the triangles, so the drawn mesh stays as it is. */
export function shape(g: THREE.BufferGeometry): Shape {
  const had = shapes.get(g); if (had) return had; const src = g.getAttribute("position"), at = new Float32Array(src.count * 3); for (let i = 0; i < src.count; i++) { at[i * 3] = src.getX(i); at[i * 3 + 1] = src.getY(i); at[i * 3 + 2] = src.getZ(i); }
  const own = new THREE.BufferGeometry(); own.setAttribute("position", new THREE.BufferAttribute(at, 3)); if (g.index) own.setIndex(new THREE.BufferAttribute(Uint32Array.from(g.index.array), 1)); own.computeBoundingSphere();
  const made = { tree: new MeshBVH(own), middle: own.boundingSphere!.center.clone(), radius: own.boundingSphere!.radius }; shapes.set(g, made); return made;
}
/** One copy of a shape in the world. `matrix` may be a live one: call `settle` after it has changed. */
export function solid(s: Shape, matrix: THREE.Matrix4, extra: Extra = {}): Extract<Solid, { kind: "mesh" }> { const m = { kind: "mesh" as const, shape: s, matrix, inverse: new THREE.Matrix4(), at: new THREE.Vector3(), radius: 0, scale: 1, ...extra }; settle(m); return m; }
export function settle(s: Extract<Solid, { kind: "mesh" }>) { s.inverse.copy(s.matrix).invert(); size.setFromMatrixScale(s.matrix); s.scale = Math.min(size.x, size.y, size.z); s.radius = s.shape.radius * Math.max(size.x, size.y, size.z); s.at.copy(s.shape.middle).applyMatrix4(s.matrix); }

/** The least it can be from `p` to `s`, without looking closely. */
export function rough(s: Solid, p: THREE.Vector3) { if (s.kind !== "box") return p.distanceTo(s.at) - s.radius; const e = s.matrix.elements; return Math.hypot(p.x - e[12], p.y - e[13], p.z - e[14]) - s.half.length(); }

/** Meters from `p` to the surface of `s`, or Infinity past `most`. `n` gets the way out. Below 0 only inside a ball or a box: a mesh is a skin. */
export function gap(s: Solid, p: THREE.Vector3, most: number, n: THREE.Vector3): number {
  if (rough(s, p) > most) return Infinity;
  if (s.kind === "sphere") { n.subVectors(p, s.at); const d = n.length(); n.divideScalar(d || 1); return d - s.radius; }
  if (s.kind === "mesh") { local.copy(p).applyMatrix4(s.inverse); if (!s.shape.tree.closestPointToPoint(local, hit, 0, most / s.scale)) return Infinity; n.subVectors(p, hit.point.applyMatrix4(s.matrix)); const d = n.length(); if (d > most) return Infinity; if (d > 1e-6) n.divideScalar(d); else n.set(0, 1, 0); return d; }
  local.copy(p).applyMatrix4(s.inverse); const h = s.half; n.set(local.x - clamp(local.x, -h.x, h.x), local.y - clamp(local.y, -h.y, h.y), local.z - clamp(local.z, -h.z, h.z)); let d = n.length();
  if (d > 1e-6) n.divideScalar(d); else { const x = h.x - Math.abs(local.x), y = h.y - Math.abs(local.y), z = h.z - Math.abs(local.z); d = -Math.min(x, y, z); n.set(x <= y && x <= z ? Math.sign(local.x) || 1 : 0, y < x && y <= z ? Math.sign(local.y) || 1 : 0, z < x && z < y ? Math.sign(local.z) || 1 : 0); }
  n.transformDirection(s.matrix); return d;
}
/** Meters along a line to the first surface, or `far`. */
export function strike(list: Solid[], o: THREE.Vector3, way: THREE.Vector3, far: number, skip?: Solid) {
  let best = far;
  for (const s of list) {
    if (s === skip) continue; const c = s.kind === "box" ? from.setFromMatrixPosition(s.matrix) : from.copy(s.at), r = s.kind === "box" ? s.half.length() : s.radius, along = clamp(c.sub(o).dot(way), 0, best); if (from.addScaledVector(way, -along).lengthSq() > r * r) continue;
    if (s.kind === "sphere") { const b = local.subVectors(o, s.at).dot(way), k = local.lengthSq() - s.radius ** 2, d = b * b - k; if (k > 0 && b < 0 && d >= 0) best = Math.min(best, -b - Math.sqrt(d)); continue; }
    ray.origin.copy(o).applyMatrix4(s.inverse); ray.direction.copy(way).transformDirection(s.inverse);
    if (s.kind === "box") { const p = ray.intersectBox(new THREE.Box3(s.half.clone().negate(), s.half), local); if (p) best = Math.min(best, p.applyMatrix4(s.matrix).distanceTo(o)); continue; }
    const h = s.shape.tree.raycastFirst(ray, THREE.DoubleSide, 0, best / s.scale); if (h) best = Math.min(best, h.point.applyMatrix4(s.matrix).distanceTo(o));
  }
  return best;
}
