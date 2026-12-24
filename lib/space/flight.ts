import * as THREE from "three";
import { box, gap, rough, strike, type Solid } from "./solid";

export { box, type Solid };

/** What the visitor asks for. Every axis runs from -1 to 1: `x` right, `y` up, `z` forward. */
export type Steer = { x: number; y: number; z: number; roll: number; boost: boolean };
export const FLIGHT = {
  cruise: 24, boost: 130, // m/s. The places are 200 to 900 m apart: a boost takes seconds, a cruise lets you look around.
  hurry: 30, // m/s a boost never drops below, so asking to go fast always does something (DESIGN.md section 4)
  slowest: 5, // m/s close to a surface, so rooms can be flown by hand
  ease: 1.5, coast: 0.55, // how fast speed is gained, and how slowly it fades: weight without ice
  radius: 1.1, pitch: 1.45, turnRate: 1.5,
};

/** The part of a craft that touches things: balls in its own space, where -Z is ahead. */
type Ball = readonly [x: number, y: number, z: number, r: number];
/** What you fly. The ship is faster, heavier to start and needs more room than the suit. */
export type Craft = { cruise: number; boost: number; hurry: number; slowest: number; ease: number; coast: number; /** reach of the whole craft from its middle */ radius: number; mass: number; balls: readonly Ball[] };
const both = (x: number, y: number, z: number, r: number): Ball[] => [[x, y, z, r], [-x, y, z, r]];
/** The Needle as it is drawn: two booms that thin to a point ahead, the pod between them, the arched tail and its wings. */
const NEEDLE: Ball[] = [...Array.from({ length: 20 }, (_, i) => 9 - i * 0.69).flatMap((z) => both(2.7, z > 4 ? -0.24 : -0.2, z, 0.97)), ...both(2.7, -0.1, -5.1, 0.7), ...both(2.7, -0.1, -6, 0.5), ...both(2.7, 0, -6.9, 0.35), ...both(2.7, 0, -7.7, 0.25), ...both(2.7, 0, -8.5, 0.2), ...both(2.7, 0, -9.2, 0.18), ...both(2.7, 0, -9.42, 0.1), [0, 0, 1.6, 0.9], [0, -0.05, 0.6, 1.15], [0, -0.05, -0.6, 1.2], [0, -0.1, -1.8, 1], [0, -0.2, -2.9, 0.65], ...[6.7, 7.4, 8.1].flatMap((z): Ball[] => [...both(0.6, 1.3, z, 0.42), ...both(1.2, 1.25, z, 0.45), ...both(1.8, 1, z, 0.5), [0, 1.3, z, 0.42]]), ...both(1.5, 0, 0.9, 0.6), ...[5.7, 6.4, 7.1].flatMap((z) => [...both(4.15, -0.05, z, 0.42), ...both(3.7, -0.05, z, 0.45)])];
export const SUIT: Craft = { ...FLIGHT, mass: 160, balls: [[0, 0, 0, FLIGHT.radius]] }, SHIP: Craft = { cruise: 48, boost: 260, hurry: 60, slowest: 9, ease: 1.1, coast: 0.45, radius: 10, mass: 9000, balls: NEEDLE };
/** Meters a craft moves between two looks at what it touches. */
const HOP = 0.7;

const clamp = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;

/** The flyer: where it is, where it looks and how it moves. No drawing here, so it can be tested. */
export class Flight {
  readonly at = new THREE.Vector3(); readonly velocity = new THREE.Vector3(); readonly look = new THREE.Quaternion();
  yaw = 0; pitch = 0; roll = 0; /** which way the craft itself points, and where it wants to: a wall can hold a ship back while you look on */ readonly body = new THREE.Quaternion(); readonly heading = new THREE.Quaternion(); /** meters to the nearest solid */ clear = Infinity; /** how hard it was just hit, in m/s, and by what */ bump = 0; struck: Solid | null = null; craft: Craft = SUIT;
  private want = new THREE.Vector3(); private p = new THREE.Vector3(); private n = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, "YXZ"); private b = new THREE.Vector3(); private was = new THREE.Vector3(); private turned = new THREE.Quaternion(); private close: Solid[] = []; private deep = 0; private last = new THREE.Vector3(1e9, 0, 0);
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
    // Short hops, each checked, so nothing is ever passed through or left stuck in.
    const long = this.speed * dt, hops = Math.max(1, Math.ceil(long / HOP)), h = dt / hops, one = this.craft.balls.length === 1; this.bump = 0; this.gather(long + this.craft.radius + 1); if (one) this.body.copy(this.look); if (this.last.distanceTo(this.at) > 0.5) this.deep = Infinity; // put here from outside, maybe into something: let it work its way out
    for (let i = 0; i < hops; i++) {
      this.was.copy(this.at); this.turned.copy(this.body); this.at.addScaledVector(this.velocity, h); if (!one) this.body.slerp(this.heading, 1 - Math.exp(-h * 4.5)); if (!this.close.length || this.fits()) continue;
      // No room to turn that way: move without turning. No room at all: stay. Either way it can still be flown out.
      if (!one) { this.at.copy(this.was).addScaledVector(this.velocity, h); this.body.copy(this.turned); if (this.fits()) continue; }
      this.at.copy(this.was); this.body.copy(this.turned); this.velocity.multiplyScalar(0.6);
    }
    this.last.copy(this.at); this.clear = this.room(this.at, this.craft.boost / 1.5);
  }
  /** Out of everything, or at least no deeper in than before. */
  private fits() { const free = this.deep < 0.03, now = this.settle(); if (now > (free ? 0.03 : this.deep + 1e-3) || (free && this.crossed())) return false; this.deep = now; return true; }
  /** What could be touched in this step. */
  private gather(far: number) { this.close.length = 0; for (const s of this.solids) if (rough(s, this.at) < far) { s.sync?.(); this.close.push(s); } }
  /** Meters from a point to the nearest thing that matters for speed, or Infinity past `most`. */
  room(p: THREE.Vector3, most: number, all = false) { let best = most; for (const s of this.solids) if (all || !s.small) best = Math.min(best, gap(s, p, best, this.n)); return best < most ? best : Infinity; }
  /** Moves the craft out of everything it touches and takes away the speed into it. Gives back how deep it is still in, in meters. */
  private settle() {
    let deep = 0;
    for (let turn = 0; turn < 7; turn++) {
      deep = 0;
      for (const [x, y, z, r] of this.craft.balls) for (const s of this.close) {
        this.b.set(x, y, z).applyQuaternion(this.body).add(this.at); const over = r - gap(s, this.b, r, this.n); if (!(over > 1e-4)) continue; const l = s.loose, mine = l ? l.mass / (l.mass + this.craft.mass) : 1; if (!l) deep = Math.max(deep, over);
        this.at.addScaledVector(this.n, over * mine); const into = this.velocity.dot(this.n) - (l ? l.velocity.dot(this.n) : 0); if (into < 0) { this.velocity.addScaledVector(this.n, -into * 1.25 * mine); if (-into * mine > this.bump) { this.bump = -into * mine; this.struck = s; } }
        if (l) l.shove(this.p.copy(this.n).multiplyScalar(-over * (1 - mine)), this.want.copy(this.n).multiplyScalar(Math.min(into, 0) * 1.25 * (1 - mine)), this.b);
      }
      if (deep < 0.004) break;
    }
    return deep;
  }
  /** Whether any part of the craft went through a surface since the last hop. */
  private crossed() {
    const firm = this.close.filter((s) => !s.loose); if (!firm.length) return false;
    for (const [x, y, z] of this.craft.balls) { this.p.set(x, y, z).applyQuaternion(this.turned).add(this.was); this.b.set(x, y, z).applyQuaternion(this.body).add(this.at).sub(this.p); const d = this.b.length(); if (d > 1e-5 && strike(firm, this.p, this.b.divideScalar(d), d) < d - 1e-6) return true; }
    return false;
  }
  /** How far a ball can go from `from` along `way` before it touches something solid. The camera uses it to stay out of walls. */
  reach(from: THREE.Vector3, way: THREE.Vector3, far: number, ball: number) {
    if (!ball) return strike(this.solids, from, way, far); const near = this.solids.filter((s) => !s.loose && rough(s, from) < far + ball); let t = 0;
    for (let i = 0; i < 48 && t < far; i++) { this.p.copy(way).multiplyScalar(t).add(from); let free = far - t + ball; for (const s of near) free = Math.min(free, gap(s, this.p, free, this.n)); if (free - ball < 0.01) return t; t += Math.max(free - ball, 0.01); }
    return Math.min(t, far);
  }
  /** The soft end of the world: outward speed fades to nothing over `soft` meters past the edge, and a pull brings you back. */
  keep(center: THREE.Vector3, radius: number, soft: number, dt: number) {
    this.n.subVectors(this.at, center); const d = this.n.length(), out = d - radius; if (out <= 0) return; this.n.divideScalar(d); const away = this.velocity.dot(this.n), most = Math.max(0, 1 - out / soft) * this.craft.boost; if (away > most) this.velocity.addScaledVector(this.n, most - away); this.velocity.addScaledVector(this.n, -dt * Math.min(140, out * 2.2)); if (out > soft) this.at.copy(center).addScaledVector(this.n, radius + soft);
  }
}
