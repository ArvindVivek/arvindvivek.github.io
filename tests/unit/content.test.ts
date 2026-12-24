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

// The Kitchen Labs apps this site shows. Changing the set is an owner decision: change it here too.
const CURATED = ["e4", "spark", "autolabel", "ukiyoduels", "hanoot", "ukiyo", "glint", "playground"];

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
  it("studio shows only the hand-picked Kitchen Labs apps, in this order", () => {
    const s = getStudio();
    expect(s.apps.map((a) => a.slug)).toEqual(CURATED);
    expect(s.apps.length).toBe(projects.filter((p) => p.kind === "kitchenlabs").length);
    expect(s.url).toBe("https://kitchenlabs-one.vercel.app");
  });
  it("studio copy holds no number that goes stale as the studio grows", () => {
    expect(JSON.stringify(json("studio.json")).replace(json("studio.json").url, "")).not.toMatch(/\d/);
  });
  it("labels Hanoot as coming soon with no link out", () => {
    const h = getProject("hanoot")!;
    expect(h.status).toBe("coming-soon");
    expect(h.links).toEqual([]);
    expect(projects.filter((p) => p.status === "coming-soon").map((p) => p.slug)).toEqual(["hanoot"]);
  });
  it("gives every other studio app a live link and a studio page", () => {
    for (const a of getStudio().apps.filter((a) => a.slug !== "hanoot")) {
      expect(a.links.some((l) => l.kind === "live"), a.slug).toBe(true);
      expect(a.links.some((l) => l.href === `https://kitchenlabs-one.vercel.app/apps/${a.slug}`), a.slug).toBe(true);
    }
  });
  it("presents hackathon projects as hackathon builds, not studio apps", () => {
    for (const slug of ["day1", "lumina", "mosaic", "synapse", "thrifty"]) {
      const p = getProject(slug)!;
      expect(p.kind, slug).toBe("hackathon");
      expect(p.hackathon, slug).not.toBeNull();
      expect(p.links.some((l) => l.href.includes("kitchenlabs")), slug).toBe(false);
    }
  });
  it("sends the old pages of removed apps to the studio, and never a page that exists", () => {
    const { redirects } = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
    expect(redirects).toHaveLength(1);
    expect(redirects[0].destination).toBe(getStudio().url);
    const slugs = /\(([^)]+)\)/.exec(redirects[0].source)![1].split("|");
    expect(slugs).toHaveLength(27); // the 37 apps shown before 2026-12-23, less 5 kept and 5 hackathon builds
    for (const s of slugs) expect(getProject(s), s).toBeNull();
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
