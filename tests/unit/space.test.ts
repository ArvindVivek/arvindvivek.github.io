import { existsSync, readdirSync, statSync } from "node:fs";
import { Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { LINKS } from "../../lib/site";
import { EDGE, PLACE_IDS, PLACES } from "../../lib/space/map";

const size = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((n, f) => n + (f.isDirectory() ? size(`${dir}/${f.name}`) : statSync(`${dir}/${f.name}`).size), 0);

describe("the open world", () => {
  it("weighs at most 25 MB in all", () => { expect(size("public/space")).toBeLessThan(25e6); });
  it("keeps every place inside the world's edge, and every arrival point clear of the place itself", () => {
    for (const id of PLACE_IDS) { const p = PLACES[id], at = new Vector3(...p.at); if (id !== "hole") expect(at.distanceTo(EDGE.at)).toBeLessThan(EDGE.radius); expect(new Vector3(...p.stand).distanceTo(EDGE.at)).toBeLessThan(EDGE.radius); expect(new Vector3(...p.stand).distanceTo(at)).toBeGreaterThan(id === "leviathan" || id === "garden" ? 40 : p.radius); }
  });
  it("has the astronaut and his textures", () => { for (const f of ["astronaut.glb", ...["color", "orm", "normal", "glow"].map((m) => `astronaut-${m}.webp`)]) expect(existsSync(`public/space/${f}`)).toBe(true); });
  it("links to email, GitHub, LinkedIn and X, in that order", () => { expect(LINKS.map((l) => l.label)).toEqual(["Email", "GitHub", "LinkedIn", "X"]); });
});
