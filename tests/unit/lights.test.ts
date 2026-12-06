import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { LIGHTS_KEY, getLights, initialLights, parseLights, setLights, subscribe } from "@/lib/lights";
import type { Lights } from "@/lib/contracts";

function fakeStorage(seed: Record<string, string> = {}) {
  const m = new Map(Object.entries(seed));
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    map: m,
  };
}

function fakeDocument(lights?: Lights) {
  return { documentElement: { dataset: lights ? { lights } : ({} as Record<string, string>), style: { transition: "" }, offsetHeight: 0 } };
}

afterEach(() => vi.unstubAllGlobals());

describe("lights", () => {
  it("parses only valid stored values", () => {
    expect(parseLights("on")).toBe("on");
    expect(parseLights("off")).toBe("off");
    expect(parseLights(null)).toBeNull();
    expect(parseLights("dim")).toBeNull();
  });

  it("opens the home page dark in a fresh session, lit for reduced motion or a deep reload", () => {
    const base = { path: "/", stored: null, reducedMotion: false, deep: false } as const;
    expect(initialLights(base)).toBe("off");
    expect(initialLights({ ...base, reducedMotion: true })).toBe("on");
    expect(initialLights({ ...base, deep: true })).toBe("on");
    expect(initialLights({ ...base, stored: "on" })).toBe("on");
    expect(initialLights({ ...base, stored: "off" })).toBe("off");
  });

  it("keeps the session's choice on other routes, lit by default", () => {
    const base = { path: "/work/", stored: null, reducedMotion: false, deep: false } as const;
    expect(initialLights(base)).toBe("on");
    expect(initialLights({ ...base, stored: "off" })).toBe("off");
    expect(initialLights({ ...base, path: "/work/lumina/", stored: "off", reducedMotion: true })).toBe("off");
    expect(initialLights({ ...base, stored: "on" })).toBe("on");
  });

  it("setLights mirrors to <html>, saves the choice and notifies listeners", () => {
    const doc = fakeDocument("on");
    const store = fakeStorage();
    vi.stubGlobal("document", doc);
    vi.stubGlobal("window", { sessionStorage: store });
    const seen: Lights[] = [];
    const off = subscribe((v) => seen.push(v));
    setLights("off");
    expect(getLights()).toBe("off");
    expect(store.map.get(LIGHTS_KEY)).toBe("off");
    setLights("off");
    setLights("on", { instant: true });
    expect(doc.documentElement.dataset.lights).toBe("on");
    expect(store.map.get(LIGHTS_KEY)).toBe("on");
    expect(seen).toEqual(["off", "on"]);
    off();
  });

  it("still switches when session storage throws", () => {
    vi.stubGlobal("document", fakeDocument("on"));
    vi.stubGlobal("window", {
      sessionStorage: {
        setItem: () => {
          throw new Error("denied");
        },
      },
    });
    expect(() => setLights("off")).not.toThrow();
    expect(getLights()).toBe("off");
  });

  it("the pre-paint script in app/layout.tsx matches initialLights for every case", () => {
    const src = readFileSync(path.resolve(import.meta.dirname, "../../app/layout.tsx"), "utf8");
    const script = /const PRE_PAINT = `([^`]*)`/.exec(src)?.[1];
    expect(script).toBeTruthy();
    const run = new Function("document", "location", "window", "sessionStorage", script!);
    for (const p of ["/", "/work/", "/work/lumina/"])
      for (const stored of [null, "on", "off"] as const)
        for (const reducedMotion of [false, true])
          for (const deep of [false, true]) {
            const doc = fakeDocument();
            const win = { matchMedia: () => ({ matches: reducedMotion }), scrollY: deep ? 900 : 0, innerHeight: 1000 };
            run(doc, { pathname: p }, win, fakeStorage(stored ? { [LIGHTS_KEY]: stored } : {}));
            const got = doc.documentElement.dataset.lights === "off" ? "off" : "on";
            expect(got, JSON.stringify({ p, stored, reducedMotion, deep })).toBe(
              initialLights({ path: p, stored, reducedMotion, deep }),
            );
          }
  });
});
