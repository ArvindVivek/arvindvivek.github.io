import { Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { box, FLIGHT, Flight, type Steer } from "../../lib/space/flight";

const steer = (s: Partial<Steer> = {}): Steer => ({ x: 0, y: 0, z: 0, roll: 0, boost: false, ...s });
const fly = (f: Flight, seconds: number, s: Partial<Steer>, fps = 60) => { for (let i = 0; i < seconds * fps; i++) f.step(1 / fps, steer(s)); };

describe("flight", () => {
  it("reaches cruise and boost speed, then coasts to a stop", () => {
    const f = new Flight(); fly(f, 4, { z: 1 }); expect(f.speed).toBeCloseTo(FLIGHT.cruise, 0); expect(f.at.z).toBeLessThan(-50);
    fly(f, 5, { z: 1, boost: true }); expect(f.speed).toBeGreaterThan(FLIGHT.boost * 0.98); fly(f, 12, {}); expect(f.speed).toBeLessThan(0.5);
  });
  it("goes where it looks", () => { const f = new Flight(); f.turn(-Math.PI / 2, 0); fly(f, 2, { z: 1 }); expect(f.at.x).toBeGreaterThan(20); expect(Math.abs(f.at.z)).toBeLessThan(0.01); });
  it("never passes through a turned wall, even at full boost and a low frame rate", () => {
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.4), middle = new Vector3(0, 0, -200), wall = box(middle, turn, new Vector3(300, 300, 0.5)), f = new Flight([wall]); f.velocity.set(0, 0, -FLIGHT.boost);
    for (let i = 0; i < 200; i++) { f.step(0.05, steer({ z: 1, boost: true })); expect(f.at.clone().sub(middle).applyQuaternion(turn.clone().invert()).z).toBeGreaterThan(0); }
  });
  it("slows down near a surface and is pushed out of a sphere", () => {
    const f = new Flight([{ kind: "sphere", at: new Vector3(0, 0, -30), radius: 10 }]); fly(f, 6, { z: 1 }); expect(f.at.distanceTo(new Vector3(0, 0, -30))).toBeGreaterThanOrEqual(10 + FLIGHT.radius - 1e-6); expect(f.limit(false)).toBe(FLIGHT.slowest); expect(f.limit(true)).toBe(FLIGHT.hurry);
  });
  it("measures how much room the camera has, past turned boxes and spheres", () => {
    const f = new Flight([box(new Vector3(0, 0, 10), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 2), new Vector3(5, 5, 1)), { kind: "sphere", at: new Vector3(20, 0, 0), radius: 4 }]), o = new Vector3();
    expect(f.reach(o, new Vector3(0, 0, 1), 9, 0.4)).toBeCloseTo(4.6); expect(f.reach(o, new Vector3(1, 0, 0), 30, 0.4)).toBeCloseTo(15.6); expect(f.reach(o, new Vector3(0, 0, -1), 9, 0.4)).toBe(9);
  });
  it("cannot leave the world, and is brought back", () => {
    const f = new Flight(), c = new Vector3(); for (let i = 0; i < 1800; i++) { f.step(1 / 60, steer({ z: 1, boost: true })); f.keep(c, 500, 150, 1 / 60); expect(f.at.length()).toBeLessThanOrEqual(650.01); }
    for (let i = 0; i < 900; i++) { f.step(1 / 60, steer()); f.keep(c, 500, 150, 1 / 60); } expect(f.at.length()).toBeLessThan(505);
  });
  it("gives the same path at 30 and 120 frames a second", () => { const a = new Flight(), b = new Flight(); fly(a, 3, { z: 1 }, 30); fly(b, 3, { z: 1 }, 120); expect(a.at.distanceTo(b.at)).toBeLessThan(1.5); });
});
