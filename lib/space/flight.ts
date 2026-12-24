import * as THREE from "three";

/** What the visitor asks for. Every axis runs from -1 to 1: `x` right, `y` up, `z` forward. */
export type Steer = { x: number; y: number; z: number; roll: number; boost: boolean };
/** Something solid, in world space. Boxes may be turned; `inverse` takes a world point into the box's own space. */
export type Solid = { kind: "sphere"; at: THREE.Vector3; radius: number } | { kind: "box"; half: THREE.Vector3; matrix: THREE.Matrix4; inverse: THREE.Matrix4 };

export const FLIGHT = {
  cruise: 24, boost: 130, // m/s. The places are 200 to 900 m apart: a boost takes seconds, a cruise lets you look around.
  hurry: 30, // m/s a boost never drops below, so asking to go fast always does something (DESIGN.md section 4)
  slowest: 5, // m/s close to a surface, so rooms can be flown by hand
  ease: 1.5, coast: 0.55, // how fast speed is gained, and how slowly it fades: weight without ice
  radius: 1.1, pitch: 1.45, turnRate: 1.5,
};

/** What you fly. The ship is faster, heavier to start and needs more room than the suit. */
export type Craft = { cruise: number; boost: number; hurry: number; slowest: number; ease: number; coast: number; radius: number };
export const SUIT: Craft = FLIGHT, SHIP: Craft = { cruise: 48, boost: 260, hurry: 60, slowest: 9, ease: 1.1, coast: 0.45, radius: 3.4 }; // 3.4 m still fits the trench, which is clear for 3 m plus 1.88

const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

/** The flyer: where it is, where it looks and how it moves. No drawing here, so it can be tested. */
export class Flight {
  readonly at = new THREE.Vector3(); readonly velocity = new THREE.Vector3(); readonly look = new THREE.Quaternion();
  yaw = 0; pitch = 0; roll = 0; /** meters to the nearest solid */ clear = Infinity; /** how hard it was just hit, in m/s */ bump = 0; craft: Craft = SUIT;
  private want = new THREE.Vector3(); private p = new THREE.Vector3(); private n = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, "YXZ");
  constructor(public solids: Solid[] = []) {}

  turn(yaw: number, pitch: number) { this.yaw += yaw; this.pitch = clamp(this.pitch + pitch, -FLIGHT.pitch, FLIGHT.pitch); }
  get speed() { return this.velocity.length(); }
  /** The top speed here: the closer to a surface, the gentler. */
  limit(boost: boolean) { return clamp(this.clear * 1.5, boost ? this.craft.hurry : this.craft.slowest, boost ? this.craft.boost : this.craft.cruise); }

  step(dt: number, s: Steer) {
    // Strafing also swings the view a little, so W, A, S and D alone can take you anywhere.
    this.turn(-s.x * (s.z ? 0.55 : 0.22) * dt, 0); this.roll = damp(this.roll, clamp(-s.x * 0.42 + s.roll * 0.9, -1.2, 1.2), 2.6, dt); this.look.setFromEuler(this.e.set(this.pitch, this.yaw, 0));
    const asked = Math.min(1, Math.hypot(s.x, s.y, s.z)); this.want.set(s.x, s.y, -s.z); if (asked) this.want.normalize().multiplyScalar(asked * this.limit(s.boost)).applyQuaternion(this.look);
    const k = 1 - Math.exp(-dt * (asked ? this.craft.ease * (this.want.lengthSq() < this.velocity.lengthSq() ? 1.8 : 1) : this.craft.coast)); this.velocity.lerp(this.want, k);
    // Short hops, so a boost can never pass through a wall.
    const hops = Math.max(1, Math.ceil((this.speed * dt) / (this.craft.radius * 0.8))); this.bump = 0; for (let i = 0; i < hops; i++) { this.at.addScaledVector(this.velocity, dt / hops); this.push(); }
  }
  /** How far a ball can go from `from` along `way` before it touches something solid. The camera uses it to stay out of walls. */
  reach(from: THREE.Vector3, way: THREE.Vector3, far: number, ball: number) {
    let best = far;
    for (const s of this.solids) {
      if (s.kind === "sphere") { this.p.subVectors(from, s.at); const r = s.radius + ball, b = this.p.dot(way), c = this.p.lengthSq() - r * r, d = b * b - c; if (c <= 0 || b >= 0 || d < 0) continue; best = Math.min(best, -b - Math.sqrt(d)); continue; }
      const o = this.p.copy(from).applyMatrix4(s.inverse), w = this.n.copy(way).transformDirection(s.inverse); let enter = -Infinity, leave = Infinity;
      for (const k of ["x", "y", "z"] as const) { const h = s.half[k] + ball; if (Math.abs(w[k]) < 1e-6) { if (Math.abs(o[k]) > h) { leave = -1; break; } continue; } const a = (-h - o[k]) / w[k], b = (h - o[k]) / w[k]; enter = Math.max(enter, Math.min(a, b)); leave = Math.min(leave, Math.max(a, b)); }
      if (enter > 0 && enter <= leave) best = Math.min(best, enter);
    }
    return best;
  }
  /** The soft end of the world: outward speed fades to nothing over `soft` meters past the edge, and a pull brings you back. */
  keep(center: THREE.Vector3, radius: number, soft: number, dt: number) {
    this.n.subVectors(this.at, center); const d = this.n.length(), out = d - radius; if (out <= 0) return; this.n.divideScalar(d); const away = this.velocity.dot(this.n), most = Math.max(0, 1 - out / soft) * this.craft.boost; if (away > most) this.velocity.addScaledVector(this.n, most - away); this.velocity.addScaledVector(this.n, -dt * Math.min(140, out * 2.2)); if (out > soft) this.at.copy(center).addScaledVector(this.n, radius + soft);
  }
  private push() {
    this.clear = Infinity;
    for (const s of this.solids) {
      let gap: number;
      if (s.kind === "sphere") { this.n.copy(this.at).sub(s.at); const d = this.n.length(); gap = d - s.radius; this.n.divideScalar(d || 1); }
      else {
        this.p.copy(this.at).applyMatrix4(s.inverse); const h = s.half, q = this.n.set(clamp(this.p.x, -h.x, h.x), clamp(this.p.y, -h.y, h.y), clamp(this.p.z, -h.z, h.z)); this.n.subVectors(this.p, q); gap = this.n.length();
        if (gap > 1e-6) this.n.divideScalar(gap);
        else { const x = h.x - Math.abs(this.p.x), y = h.y - Math.abs(this.p.y), z = h.z - Math.abs(this.p.z); gap = -Math.min(x, y, z); this.n.set(x <= y && x <= z ? Math.sign(this.p.x) || 1 : 0, y < x && y <= z ? Math.sign(this.p.y) || 1 : 0, z < x && z < y ? Math.sign(this.p.z) || 1 : 0); }
        this.n.transformDirection(s.matrix);
      }
      const over = this.craft.radius - gap; if (over > 0) { this.at.addScaledVector(this.n, over); const into = this.velocity.dot(this.n); if (into < 0) { this.velocity.addScaledVector(this.n, -into * 1.25); this.bump = Math.max(this.bump, -into); } gap = this.craft.radius; }
      this.clear = Math.min(this.clear, gap);
    }
  }
}
export function box(center: THREE.Vector3, turn: THREE.Quaternion, half: THREE.Vector3): Solid { const matrix = new THREE.Matrix4().compose(center, turn, new THREE.Vector3(1, 1, 1)); return { kind: "box", half, matrix, inverse: matrix.clone().invert() }; }
