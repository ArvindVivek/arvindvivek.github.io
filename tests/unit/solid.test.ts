import { BoxGeometry, BufferGeometry, Group, Matrix4, Mesh, MeshBasicMaterial, Object3D, PlaneGeometry, Quaternion, TorusGeometry, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { Flight, SHIP, type Solid, type Steer } from "../../lib/space/flight";
import { Drifting } from "../../lib/space/loose";
import { gap, shape, solid, strike } from "../../lib/space/solid";
import { Thrusters } from "../../lib/space/thrusters";

const steer = (s: Partial<Steer> = {}): Steer => ({ x: 0, y: 0, z: 0, roll: 0, boost: false, ...s });
const put = (g: BufferGeometry, x = 0, y = 0, z = 0, turn = new Quaternion(), scale = 1) => solid(shape(g), new Matrix4().compose(new Vector3(x, y, z), turn, new Vector3(scale, scale, scale)));
const touching = (f: Flight, list: Solid[]) => Math.max(...f.craft.balls.map(([x, y, z, r]) => { const p = new Vector3(x, y, z).applyQuaternion(f.body).add(f.at), n = new Vector3(); return r - Math.min(...list.map((s) => gap(s, p, 50, n))); }));

describe("touching what is drawn", () => {
  it("measures and hits a turned, scaled copy", () => {
    const s = put(new BoxGeometry(2, 2, 2), 10, 0, 0, new Quaternion(), 3), n = new Vector3(); expect(gap(s, new Vector3(0, 0, 0), 50, n)).toBeCloseTo(7); expect(n.x).toBeCloseTo(-1); expect(strike([s], new Vector3(), new Vector3(1, 0, 0), 50)).toBeCloseTo(7); expect(gap(s, new Vector3(), 5, n)).toBe(Infinity);
  });
  it("never lets the suit through a sheet with no thickness, from either side, at any frame rate", () => {
    for (const fps of [20, 60]) for (const side of [1, -1]) { const list = [put(new PlaneGeometry(400, 400), 0, 0, -40 * side)], f = new Flight(list); f.yaw = side > 0 ? 0.3 : Math.PI + 0.3; for (let i = 0; i < fps * 6; i++) { f.step(1 / fps, steer({ z: 1, boost: true })); expect(f.at.z * side).toBeGreaterThan(-40 + 1.05); } }
  });
  it("flies through a hole that is really open, and not through the ring round it", () => {
    const ring = put(new TorusGeometry(6, 2, 12, 40), 0, 0, -30), a = new Flight([ring]), b = new Flight([ring]); b.at.x = 6; for (let i = 0; i < 240; i++) { a.step(1 / 60, steer({ z: 1 })); b.step(1 / 60, steer({ z: 1 })); expect(touching(b, [ring])).toBeLessThan(0.05); } expect(a.at.z).toBeLessThan(-40);
  });
  it("keeps every part of the Needle out of walls while it flies, turns and is squeezed", () => {
    const list = [put(new BoxGeometry(60, 40, 300), 0, 0, 0), put(new BoxGeometry(8, 30, 8), 6, 0, -60, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.5))], f = new Flight(list); f.craft = SHIP; let worst = 0;
    for (let i = 0; i < 900; i++) { f.turn(Math.sin(i / 70) * 0.03, Math.sin(i / 45) * 0.012); f.step(i % 200 < 100 ? 1 / 60 : 0.05, steer({ z: 1, boost: i % 300 > 150 })); f.heading.copy(f.look); worst = Math.max(worst, touching(f, list)); expect(Math.abs(f.at.x)).toBeLessThan(30); } expect(worst).toBeLessThan(0.06);
  });
  it("can always leave a tight corner again", () => { const f = new Flight([put(new BoxGeometry(20, 20, 20))]); f.yaw = 0.78; for (let i = 0; i < 300; i++) f.step(1 / 60, steer({ z: 1, y: 1 })); const from = f.at.clone(); f.yaw += Math.PI; for (let i = 0; i < 90; i++) f.step(1 / 60, steer({ z: 1 })); expect(f.at.distanceTo(from)).toBeGreaterThan(3); });
});

describe("loose things", () => {
  it("are knocked away by him and stay inside the room", () => {
    const file = new Group(), crate = new Mesh(new BoxGeometry(0.8, 0.8, 0.8), new MeshBasicMaterial()); crate.name = "f00_LOD0"; file.add(crate); const d = new Drifting(file, [{ node: "f00", group: "loose", m: [0, 0, -5, 0, 0, 0, 1, 1, 1, 1] }], new Object3D(), () => new MeshBasicMaterial()), room = put(new BoxGeometry(24, 24, 24)), f = new Flight([room, ...d.solids]), b = d.bodies[0]; let fast = 0;
    for (let i = 0; i < 600; i++) { f.step(1 / 60, steer({ z: i < 90 ? 1 : 0 })); d.update(1 / 60, f, i < 90 ? 0.6 : 0); fast = Math.max(fast, b.velocity.length()); for (const x of b.at.toArray()) expect(Math.abs(x)).toBeLessThan(12); } expect(fast).toBeGreaterThan(1);
  });
});

describe("thrusters", () => {
  it("give every jet the same trail, on slow frames too", () => {
    const on = [new Object3D(), new Object3D()]; on[0].position.x = -3; on[1].position.x = 3; const t = new Thrusters(on.map((o) => ({ on: o, at: new Vector3(), dir: new Vector3(0, -1, 0), size: 0.42, length: 7 })), 4000), pos = (t as unknown as { smoke: { geometry: BufferGeometry } }).smoke.geometry.getAttribute("position");
    t.power.fill(1); let time = 0; for (const dt of [...Array(20).fill(0.016), ...Array(22).fill(0.05)]) t.update(dt, (time += dt), new Vector3()); let left = 0, right = 0; for (let i = 0; i < pos.count; i++) if (pos.getX(i) < 0) left++; else if (pos.getX(i) > 0) right++; expect(left).toBeGreaterThan(500); expect(Math.abs(left - right) / (left + right)).toBeLessThan(0.05);
  });
});
