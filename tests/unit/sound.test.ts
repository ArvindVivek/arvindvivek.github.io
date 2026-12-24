import { describe, expect, it } from "vitest";
import { mix, type Facts } from "@/lib/space/sound";

const still: Facts = { speed: 0, push: 0, boost: false, piloting: false, ship: 0, dome: 0, deep: 0, wade: 0, wash: 0, core: null, gate: null, hole: null, relay: null };
const loud = (f: Partial<Facts>) => Object.entries(mix({ ...still, ...f })).filter(([, v]) => v.level > 0.02).map(([n]) => n).sort();

describe("what can be heard", () => {
  it("drifting alone in space: only the quiet and his breath", () => expect(loud({})).toEqual(["air", "breath"]));
  it("the suit has jets, the Needle has engines, never both", () => { expect(loud({ push: 1 })).toContain("jet"); const n = loud({ push: 1, piloting: true, boost: true, speed: 200 }); expect(n).toEqual(expect.arrayContaining(["engine", "burn", "rush"])); expect(n).not.toContain("jet"); });
  it("a place is louder and brighter the nearer it is, and silent far away", () => {
    const at = (far: number) => mix({ ...still, gate: { far, pan: 0 } }).gate; expect(at(20).level).toBeGreaterThan(at(200).level); expect(at(20).cut!).toBeGreaterThan(at(200).cut!); expect(at(5000).level).toBe(0);
    expect(mix({ ...still, hole: { far: 60, pan: 0 } }).hole.level).toBeGreaterThan(0.8);
  });
  it("water is heard only by whoever stands in it, and muffles once his head is under", () => { expect(loud({ dome: 1 })).not.toContain("water"); expect(loud({ dome: 1, deep: 0.5, wade: 2 })).toContain("water"); expect(loud({ dome: 1, deep: 0.5 })).not.toContain("under"); expect(loud({ dome: 1, deep: 1 })).toContain("under"); });
  it("no level is ever above 1 or below 0", () => { for (const speed of [0, 90, 900]) for (const far of [0, 1, 400]) for (const v of Object.values(mix({ speed, push: 1, boost: true, piloting: true, ship: 1, dome: 1, deep: 1, wade: 50, wash: 3, core: { far, pan: 1 }, gate: { far, pan: 1 }, hole: { far, pan: 1 }, relay: { far, pan: 1 } }))) { expect(v.level).toBeGreaterThanOrEqual(0); expect(v.level).toBeLessThanOrEqual(1); } });
});
