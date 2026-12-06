import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  formatRange, formatYM, getAwards, getCertifications, getEducation, getEmployers, getExperience, getHackathons,
  getProfile, getProject, getProjects, getSelectedWork, getSkills, getStudio, getVolunteer,
} from "@/lib/content";

const root = path.resolve(import.meta.dirname, "../..");
const json = (f: string) => JSON.parse(fs.readFileSync(path.join(root, "content", f), "utf8"));

describe("formatting", () => {
  it("formats year-months and plain years", () => {
    expect(formatYM("2024-11")).toBe("Nov 2024");
    expect(formatYM("2021")).toBe("2021");
    expect(formatYM(null)).toBe("");
  });
  it("marks open ranges as Now", () => {
    expect(formatRange("2025-08", null)).toEqual({ label: "Aug 2025 – Now", startYear: 2025, endYear: null, present: true });
    expect(formatRange("2023-06", "2024-01").label).toBe("Jun 2023 – Jan 2024");
  });
});

describe("projects", () => {
  const projects = getProjects();
  it("includes every project once, sorted by rank", () => {
    expect(projects.length).toBe(json("projects.json").length);
    expect(new Set(projects.map((p) => p.slug)).size).toBe(projects.length);
    for (let i = 1; i < projects.length; i++) expect(projects[i].rank).toBeGreaterThanOrEqual(projects[i - 1].rank);
  });
  it("gives every project an href and a next slug that exists", () => {
    for (const p of projects) {
      expect(p.href).toBe(`/work/${p.slug}/`);
      expect(getProject(p.nextSlug)).not.toBeNull();
    }
  });
  it("selected work holds at most 8 featured non-studio projects and 16 in storage, no overlap", () => {
    const { featured, storage, total } = getSelectedWork();
    expect(featured.length).toBeLessThanOrEqual(8);
    expect(storage.length).toBeLessThanOrEqual(16);
    expect(featured.every((p) => p.featured && !p.isStudio)).toBe(true);
    const f = new Set(featured.map((p) => p.slug));
    expect(storage.some((p) => f.has(p.slug))).toBe(false);
    expect(total).toBe(projects.length);
  });
  it("studio holds every Kitchen Labs app with usable categories", () => {
    const s = getStudio();
    expect(s.apps.length).toBe(projects.filter((p) => p.kind === "kitchenlabs").length);
    expect(s.categoriesUsable).toBe(true);
  });
});

describe("career", () => {
  it("puts Amazon first among featured roles", () => {
    expect(getExperience().featured[0].id).toBe("amazon");
  });
  it("covers every experience entry exactly once", () => {
    const { featured, groups } = getExperience();
    const n = featured.length + groups.reduce((s, g) => s + g.items.length, 0);
    expect(n).toBe(json("experience.json").length);
  });
  it("lists employers including the first school", () => {
    expect(getEmployers().at(-1)?.name).toBe(getEducation()[0].school);
  });
  it("counts awards, firsts and certifications from the JSON", () => {
    const a = getAwards();
    expect(a.items.length).toBe(json("awards.json").length);
    expect(a.firsts).toBe(json("awards.json").filter((x: { placement: string }) => x.placement === "1st").length);
    const c = getCertifications();
    expect(c.total).toBe(json("certifications.json").length);
    expect(c.groups.reduce((s, g) => s + g.items.length, 0)).toBe(c.total);
  });
  it("sorts hackathons newest first and flags wins", () => {
    const { items, wins } = getHackathons();
    for (let i = 1; i < items.length; i++) expect(items[i].date <= items[i - 1].date).toBe(true);
    expect(wins).toBeGreaterThan(0);
  });
  it("resolves most skill icons and keeps profile basics", () => {
    const items = getSkills().flatMap((g) => g.items);
    expect(items.filter((i) => i.icon).length).toBeGreaterThan(items.length / 3);
    expect(getProfile().email).toMatch(/@/);
    expect(getVolunteer().length).toBe(json("volunteer.json").length);
  });
});

describe("media", () => {
  it("every referenced local media file exists", () => {
    const missing: string[] = [];
    const walk = (v: unknown) => {
      if (typeof v === "string" && v.startsWith("/media/")) {
        if (!fs.existsSync(path.join(root, "public", v))) missing.push(v);
      } else if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === "object") Object.values(v).forEach(walk);
    };
    for (const f of fs.readdirSync(path.join(root, "content")).filter((f) => f.endsWith(".json"))) walk(json(f));
    expect(missing).toEqual([]);
  });
});
