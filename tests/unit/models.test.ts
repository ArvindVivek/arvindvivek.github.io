import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The names of the parts in a packed model, without their level. */
const parts = (file: string) => { const b = readFileSync(`public/space/${file}`), j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string }[] }; return new Set(j.nodes.map((n) => n.name.replace(/_LOD\d$/, ""))); };

describe("placement lists", () => {
  for (const [list, stock] of [["leviathan", "kit"], ["gate", "gate"], ["garden", "garden"]] as const) {
    it.skipIf(!existsSync(`public/space/${list}.json`))(`${list}: every part it places is in ${stock}.glb`, () => {
      const data = JSON.parse(readFileSync(`public/space/${list}.json`, "utf8")) as { sets: { node: string; m: number[] }[] }, have = parts(`${stock}.glb`);
      expect(data.sets.length).toBeGreaterThan(0); for (const s of data.sets) { expect(have, s.node).toContain(s.node.replace(/_LOD\d$/, "")); expect(s.m.length % 10).toBe(0); expect(s.m.every(Number.isFinite)).toBe(true); }
    });
  }
});
