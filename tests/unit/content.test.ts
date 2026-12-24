import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { formatRange, formatYM, getAwards, getCertifications, getEducation, getExperience, getHackathonGroups, getProfile, getProjects, getSkills, getFeatured, getMoreApps, getStudio, getVolunteer, toYear } from "@/lib/content";
import { SECTIONS } from "@/lib/sections";

// Next's own copy of the matcher; it ships without types.
const { pathToRegexp } = createRequire(import.meta.url)("next/dist/compiled/path-to-regexp") as {
  pathToRegexp: (source: string, keys: unknown[], options: { strict: boolean }) => RegExp;
};
const root = path.resolve(import.meta.dirname, "../..");
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(root, "content", f), "utf8"));

describe("dates", () => {
  it("formats months, years and open ranges", () => {
    expect(formatYM("2024-11")).toBe("Nov 2024");
    expect(formatYM("2021")).toBe("2021");
    expect(formatYM(null)).toBe("");
    expect(formatRange("2025-08", null)).toBe("Aug 2025 – Now");
    expect(formatRange("2023-06", "2024-01")).toBe("Jun 2023 – Jan 2024");
    expect(formatRange("2024-04", "2024-04")).toBe("Apr 2024");
  });
  it("places dates on the timeline, end month and end year included", () => {
    expect(toYear("2024-01", "start")).toBe(2024);
    expect(toYear("2024-06", "end")).toBe(2024.5);
    expect(toYear("2017", "end")).toBe(2018);
  });
});

describe("sections", () => {
  it("are in the owner's order: projects, then hackathons, volunteering last", () => {
    expect(SECTIONS.map((s) => s.id)).toEqual(["home", "experience", "projects", "hackathons", "awards", "certifications", "education", "volunteering"]);
  });
  it("wear colors that white text reads on (4.5:1)", () => {
    for (const s of SECTIONS) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(s.color.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      expect(1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05), s.id).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe("timelines", () => {
  const all = [...getExperience().flatMap((g) => g.items), ...getEducation(), ...getVolunteer()];
  it("cover every entry exactly once", () => {
    expect(getExperience().flatMap((g) => g.items).map((i) => i.id).sort()).toEqual(json("experience.json").map((e: { id: string }) => e.id).sort());
    expect(getEducation()).toHaveLength(json("education.json").length);
    expect(getVolunteer()).toHaveLength(json("volunteer.json").length);
  });
  it("give every bar a length", () => {
    for (const i of all) expect(i.end, i.id).toBeGreaterThan(i.start);
  });
  it("use the real Diploy and SimpleCell logos", () => {
    const main = getExperience()[0].items;
    expect(main.find((i) => i.id === "diploy")!.logo).toBe("/media/logos/diploy.png");
    expect(main.find((i) => i.id === "simplecell")!.logo).toBe("/media/logos/simplecell.png");
  });
});

// The projects this site shows, large and under More. Changing the set is an owner decision: change it here too.
const FEATURED = ["valvision", "e4", "autolabel", "spark"];
const MORE = ["ukiyoduels", "hanoot", "ukiyo", "glint", "playground"];

describe("projects", () => {
  it("are ValVision, Kitchen Labs apps and hackathon builds", () => {
    expect([...new Set(getProjects().map((p) => p.kind))].sort()).toEqual(["hackathon", "kitchenlabs", "product"]);
    expect(new Set(getProjects().map((p) => p.slug)).size).toBe(json("projects.json").length);
  });
  it("shows the hand-picked projects, in this order, each with an icon", () => {
    expect(getFeatured().map((a) => a.slug)).toEqual(FEATURED);
    expect(getMoreApps().map((a) => a.slug)).toEqual(MORE);
    expect([...getFeatured(), ...getMoreApps()].every((a) => a.icon)).toBe(true);
    expect(getStudio().url).toBe("https://kitchenlabs-one.vercel.app");
  });
  it("labels Hanoot as coming soon with no link out; every other app has a live link", () => {
    for (const a of [...getFeatured(), ...getMoreApps()]) {
      if (a.slug === "hanoot") expect([a.note, a.links]).toEqual(["Coming soon", []]);
      else expect(a.links.some((l) => l.kind === "live"), a.slug).toBe(true);
    }
  });
  it("groups every hackathon project once, winners first", () => {
    const groups = getHackathonGroups();
    const slugs = groups.flatMap((g) => g.items.map((p) => p.slug));
    expect(slugs.sort()).toEqual(getProjects().filter((p) => p.kind === "hackathon").map((p) => p.slug).sort());
    expect(groups[0].label).toBe("Winners");
    expect(groups[0].items.every((p) => p.award)).toBe(true);
    expect(groups.slice(1).every((g) => g.items.length > 0 && g.items.every((p) => !p.award))).toBe(true);
  });
  it("shows Strawberry with the 2023 to 2025 hackathon builds", () => {
    const group = getHackathonGroups().find((g) => g.items.some((p) => p.slug === "strawberry"));
    expect(group?.label).toBe("2023 to 2025");
  });
  it("redirects every old project page", () => {
    const { redirects } = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8")) as { redirects: { source: string; destination: string }[] };
    // Strict matching, as Vercel does it: a trailing slash counts unless the source allows one.
    const to = (url: string) => redirects.find((r) => pathToRegexp(r.source, [], { strict: true }).test(url))?.destination;
    const both = (url: string, destination: string) => {
      expect(to(url), url).toBe(destination);
      expect(to(`${url}/`), `${url}/`).toBe(destination);
    };
    for (const p of getProjects()) both(`/work/${p.slug}`, p.kind === "hackathon" ? "/#hackathons" : "/#projects");
    both("/work/strawberry", "/#hackathons");
    both("/work/resumio", getStudio().url);
    for (const url of ["/work", "/work/diploy", "/work/not-a-project", "/work/a/b"]) both(url, "/");
    for (const url of ["/", "/workshop", "/resume.pdf"]) expect(to(url), url).toBeUndefined();
  });
});

describe("honors, skills and profile", () => {
  it("cover every award and certification", () => {
    expect(getAwards().flatMap((g) => g.items)).toHaveLength(json("awards.json").length);
    expect(getCertifications().flatMap((g) => g.items)).toHaveLength(json("certifications.json").length);
  });
  it("strikes wins in gold, silver and bronze by place", () => {
    for (const a of json("awards.json") as { id: string; placement: string }[]) {
      const metal = { "1st": "gold", winner: "gold", "2nd": "silver", "3rd": "bronze" }[a.placement];
      const win = getAwards()[0].items.find((h) => h.id === a.id);
      expect(win?.medal?.finish, a.id).toBe(metal);
    }
  });
  it("gives every certificate a badge or a logo", () => {
    for (const c of getCertifications().flatMap((g) => g.items)) if (c.id !== "arrl-technician-license") expect(c.image, c.id).toBeTruthy();
  });
  it("resolves most skill icons", () => {
    const items = getSkills().flatMap((g) => g.items);
    expect(items.filter((i) => i.icon).length).toBeGreaterThan(items.length / 3);
  });
  it("has no written pitch: no headline, and entries are not in the first person", () => {
    expect(getProfile()).not.toHaveProperty("headline");
    for (const f of ["profile.json", "experience.json", "volunteer.json"]) expect(JSON.stringify(json(f)), f).not.toMatch(/"I('m)? |does real work|end to end, from/);
  });
});

describe("media", () => {
  it("every referenced local media file exists", () => {
    const missing: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === "string" && v.startsWith("/media/")) {
        if (!fs.existsSync(path.join(root, "public", v))) missing.push(v);
      } else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    for (const f of fs.readdirSync(path.join(root, "content")).filter((f) => f.endsWith(".json"))) walk(json(f));
    expect(missing).toEqual([]);
  });
});
