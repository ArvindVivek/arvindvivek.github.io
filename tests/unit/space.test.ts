import { readdirSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LINKS } from "../../lib/site";
import { PLACE_IDS, PLACES } from "../../lib/space/places";

describe("space", () => {
  it("has every baked file, light enough to load on a phone", () => {
    const files = readdirSync("public/space");
    for (const n of ["astronaut", "ship", "rocket", "rock"]) for (const f of [`${n}.glb`, ...["color", "orm", "normal", "glow"].map((m) => `${n}-${m}.webp`)]) expect(files).toContain(f);
    expect(files.reduce((sum, f) => sum + statSync(`public/space/${f}`).size, 0)).toBeLessThan(9_000_000);
  });
  it("starts at the astronaut, and every place says what it does in a few words", () => {
    expect(PLACE_IDS[0]).toBe("astronaut");
    for (const id of PLACE_IDS) expect(PLACES[id].act.length).toBeLessThan(20);
  });
  it("links to email, GitHub, LinkedIn and X, in that order", () => { expect(LINKS.map((l) => l.label)).toEqual(["Email", "GitHub", "LinkedIn", "X"]); });
});
