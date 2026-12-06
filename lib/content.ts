// Build-time content API. The ONLY module that imports content/*.json, simple-icons and
// lib/generated/media.json. Import it from server components only (never from "use client" files).
import * as simpleIcons from "simple-icons";
import type {
  Award, Certification, CertGroup, Education, Experience, ExperienceCategory, Hackathon, Media,
  Placement, Profile, Project, ProjectKind, SkillGroup, Studio, Volunteer, AwardCategory,
} from "./content-types";
import type { MediaManifest, WallTile, WallAtlas } from "./contracts";

import profileJson from "@/content/profile.json";
import experienceJson from "@/content/experience.json";
import educationJson from "@/content/education.json";
import certificationsJson from "@/content/certifications.json";
import awardsJson from "@/content/awards.json";
import volunteerJson from "@/content/volunteer.json";
import skillsJson from "@/content/skills.json";
import projectsJson from "@/content/projects.json";
import hackathonsJson from "@/content/hackathons.json";
import studioJson from "@/content/studio.json";
import mediaJson from "@/lib/generated/media.json";

// ---------- derived types ----------
export type Range = { label: string; startYear: number | null; endYear: number | null; present: boolean };
export type ProjectView = Project & {
  href: string; thumb: Media | null; isStudio: boolean; studioCategory: string | null;
  kindLabel: string; nextSlug: string;
};
export type ExperienceView = Experience & { range: Range; roleRanges: Range[]; categoryLabel: string };
export type HackathonView = Hackathon & { dateLabel: string; won: boolean; projects: ProjectView[] };
export type AwardView = Award & {
  year: number | null; finish: "gold" | "silver" | "bronze" | "steel"; placementLabel: string; categoryLabel: string;
};
export type CertView = Certification & {
  issuedLabel: string; expiresLabel: string | null;
  art: { kind: "badge" | "logo" | "none"; src: string | null }; groupLabel: string;
};
export type Icon = { path: string; hex: string; title: string };
export type SkillGroupView = { group: string; items: { name: string; icon: Icon | null }[] };
export type StudioView = Studio & { apps: ProjectView[]; categoriesUsable: boolean };
export type VolunteerView = Volunteer & { range: Range };
export type { WallTile, WallAtlas };

// ---------- labels (DESIGN.md §3) ----------
export const EXPERIENCE_LABELS: Record<ExperienceCategory, string> = {
  work: "Jobs and internships", founder: "Startups", research: "Research", venture: "Venture capital",
  teaching: "Teaching", leadership: "Leadership", club: "Clubs and teams", early: "Early days",
};
export const KIND_LABELS: Record<ProjectKind, string> = {
  company: "Companies", product: "Products", hackathon: "Hackathon builds", kitchenlabs: "Kitchen Labs apps",
  research: "Research", oss: "Open source", school: "School", early: "Early work",
};
export const AWARD_LABELS: Record<AwardCategory, string> = {
  hackathon: "Hackathons", startup: "Startups", cyber: "Cybersecurity", academic: "Academics",
  stem: "STEM", music: "Music", service: "Service", work: "Work",
};
export const CERT_LABELS: Record<CertGroup, string> = {
  security: "Security", networking: "Networking", software: "Software", business: "Business", other: "More",
};
const PLACEMENT_LABELS: Record<Placement, string> = {
  "1st": "1st place", "2nd": "2nd place", "3rd": "3rd place", finalist: "Finalist", semifinalist: "Semifinalist",
  winner: "Winner", honor: "Honor", "top-percent": "Top ranked",
};

// Kitchen Labs app -> catalog category, copied from kitchenlabs/content/catalog.json (2026-12-05).
const STUDIO_CATEGORY: Record<string, string> = {
  hanoot: "life", titan: "life", blackjackpro: "learn", smartmenu: "life", cosmiq: "life", undertone: "life",
  anagrid: "play", overdraft: "play", ukiyo: "play", playground: "play", thrifty: "play", ukiyoduels: "play",
  roulette: "play", blackjack: "play", chessai: "play", upgrade: "play", whobot: "play", doppel: "play",
  loop: "learn", day1: "learn", ledgewise: "learn", synapse: "esports", lumina: "esports", mosaic: "esports",
  autolabel: "make", flux: "make", flow: "make", portfolio: "make", appetiteai: "make", strawberry: "make",
  resumio: "make", thetiktokrefugee: "play", simpletype: "make", meridian: "money", drift: "money",
  gridiron: "life", nexus: "money",
};

const DEFAULT_ACCENT = "#E8412A";
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- formatting ----------
export function formatYM(ym: string | null | undefined): string {
  if (!ym) return "";
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(ym);
  if (!m) return ym;
  const month = m[2] ? Number(m[2]) : 0;
  return month >= 1 && month <= 12 ? `${MONTHS[month - 1]} ${m[1]}` : m[1];
}

function yearOf(s: string | null | undefined): number | null {
  if (!s) return null;
  const m = /(\d{4})/.exec(s);
  return m ? Number(m[1]) : null;
}

export function formatRange(start: string | null | undefined, end: string | null | undefined): Range {
  const startYear = yearOf(start);
  const endYear = yearOf(end);
  const present = !end && !!start;
  const a = formatYM(start);
  const b = present ? "Now" : formatYM(end);
  const label = a && b ? (a === b ? a : `${a} – ${b}`) : a || b;
  return { label, startYear, endYear, present };
}

function validAccent(hex: string | null | undefined): string {
  return hex && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : DEFAULT_ACCENT;
}

function assertUnique(items: { id?: string; slug?: string }[], key: "id" | "slug", file: string) {
  const seen = new Set<string>();
  for (const it of items) {
    const v = it[key];
    if (!v) throw new Error(`${file}: entry missing ${key}`);
    if (seen.has(v)) throw new Error(`${file}: duplicate ${key} "${v}"`);
    seen.add(v);
  }
}

// ---------- raw data (validated once at module load, i.e. at build time) ----------
const profile = profileJson as Profile;
const experience = (experienceJson as Experience[]).map((e) => ({ ...e, accent: validAccent(e.accent) }));
const education = educationJson as Education[];
const certifications = certificationsJson as Certification[];
const awards = awardsJson as Award[];
const volunteer = volunteerJson as Volunteer[];
const skills = skillsJson as SkillGroup[];
const projectsRaw = (projectsJson as Project[]).map((p) => ({ ...p, accent: validAccent(p.accent) }));
const hackathons = hackathonsJson as Hackathon[];
const studio = studioJson as Studio;
const media = mediaJson as unknown as MediaManifest;

assertUnique(experience, "id", "experience.json");
assertUnique(education, "id", "education.json");
assertUnique(certifications, "id", "certifications.json");
assertUnique(awards, "id", "awards.json");
assertUnique(volunteer, "id", "volunteer.json");
assertUnique(projectsRaw, "id", "projects.json");
assertUnique(projectsRaw, "slug", "projects.json");
assertUnique(hackathons, "id", "hackathons.json");

// ---------- projects ----------
const projectsSorted = [...projectsRaw].sort((a, b) => a.rank - b.rank || b.year - a.year);
const projectViews: ProjectView[] = projectsSorted.map((p, i) => ({
  ...p,
  href: `/work/${p.slug}/`,
  thumb: media.thumbs?.[p.slug] ?? p.cover,
  isStudio: p.kind === "kitchenlabs",
  studioCategory: p.kind === "kitchenlabs" ? (STUDIO_CATEGORY[p.slug] ?? null) : null,
  kindLabel: KIND_LABELS[p.kind] ?? p.kind,
  nextSlug: projectsSorted[(i + 1) % projectsSorted.length].slug,
}));
const projectBySlug = new Map(projectViews.map((p) => [p.slug, p]));
const projectById = new Map(projectViews.map((p) => [p.id, p]));

export function getProfile(): Profile {
  return profile;
}

export function getProjects(): ProjectView[] {
  return projectViews;
}

export function getProject(slug: string): ProjectView | null {
  return projectBySlug.get(slug) ?? null;
}

export function getSelectedWork(): { featured: ProjectView[]; storage: ProjectView[]; total: number } {
  const nonStudio = projectViews.filter((p) => !p.isStudio);
  const featured = nonStudio.filter((p) => p.featured).slice(0, 8);
  const shown = new Set(featured.map((p) => p.slug));
  const storage = nonStudio.filter((p) => !shown.has(p.slug)).slice(0, 16);
  return { featured, storage, total: projectViews.length };
}

export function getStudio(): StudioView {
  const apps = projectViews.filter((p) => p.isStudio);
  const mapped = apps.filter((a) => a.studioCategory && studio.categories.some((c) => c.key === a.studioCategory));
  return { ...studio, apps, categoriesUsable: apps.length > 0 && mapped.length / apps.length >= 0.8 };
}

// ---------- experience ----------
function latestStart(e: Experience): string {
  return e.roles.map((r) => r.start ?? "").sort().at(-1) ?? "";
}

function toExperienceView(e: Experience): ExperienceView {
  const starts = e.roles.map((r) => r.start).filter(Boolean) as string[];
  const ends = e.roles.map((r) => r.end);
  const start = starts.sort()[0] ?? null;
  const end = ends.some((x) => x === null) ? null : ((ends.filter(Boolean) as string[]).sort().at(-1) ?? null);
  return {
    ...e,
    range: start ? formatRange(start, end) : formatRange(null, end),
    roleRanges: e.roles.map((r) => formatRange(r.start, r.end)),
    categoryLabel: EXPERIENCE_LABELS[e.category] ?? e.category,
  };
}

export function getExperience(): { featured: ExperienceView[]; groups: { label: string; items: ExperienceView[] }[] } {
  const featured = experience.filter((e) => e.featured).map(toExperienceView); // JSON order (Amazon first)
  const rest = experience.filter((e) => !e.featured);
  const groups = (Object.keys(EXPERIENCE_LABELS) as ExperienceCategory[])
    .map((cat) => ({
      label: EXPERIENCE_LABELS[cat],
      items: rest
        .filter((e) => e.category === cat)
        .sort((a, b) => latestStart(b).localeCompare(latestStart(a)))
        .map(toExperienceView),
    }))
    .filter((g) => g.items.length > 0);
  return { featured, groups };
}

export function getEmployers(): { name: string; logo: string | null }[] {
  const list = experience.filter((e) => e.featured).map((e) => ({ name: e.org, logo: e.logo }));
  if (education[0]) list.push({ name: education[0].school, logo: education[0].logo });
  return list;
}

export function getEducation(): Education[] {
  return education;
}

export function getVolunteer(): VolunteerView[] {
  return [...volunteer]
    .sort((a, b) => (b.start ?? "").localeCompare(a.start ?? ""))
    .map((v) => ({ ...v, range: formatRange(v.start, v.end) }));
}

// ---------- hackathons, awards, certifications ----------
const WIN_RE = /\b(1st|first|winner|won|best overall)\b/i;

export function getHackathons(): { items: HackathonView[]; wins: number } {
  const items = [...hackathons]
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((h) => ({
      ...h,
      dateLabel: formatYM(h.date),
      won: !!h.result && WIN_RE.test(h.result),
      projects: h.projectIds.map((id) => projectById.get(id) ?? projectBySlug.get(id)).filter(Boolean) as ProjectView[],
    }));
  return { items, wins: items.filter((h) => h.won).length };
}

function finishOf(p: Placement): AwardView["finish"] {
  if (p === "1st" || p === "winner") return "gold";
  if (p === "2nd") return "silver";
  if (p === "3rd") return "bronze";
  return "steel";
}

export function getAwards(): { items: AwardView[]; firsts: number } {
  const items = [...awards]
    .sort((a, b) => (b.date ?? "0000").localeCompare(a.date ?? "0000"))
    .map((a) => ({
      ...a,
      year: yearOf(a.date),
      finish: finishOf(a.placement),
      placementLabel: PLACEMENT_LABELS[a.placement] ?? a.placement,
      categoryLabel: AWARD_LABELS[a.category] ?? a.category,
    }));
  return { items, firsts: items.filter((a) => a.placement === "1st").length };
}

export function getCertifications(): {
  groups: { label: string; items: CertView[] }[]; total: number; topIssuers: [string, number][];
} {
  const views: CertView[] = certifications.map((c) => ({
    ...c,
    issuedLabel: formatYM(c.issued),
    expiresLabel: c.expires ? formatYM(c.expires) : null,
    art: c.badge
      ? { kind: "badge", src: c.badge }
      : c.issuerLogo
        ? { kind: "logo", src: c.issuerLogo }
        : { kind: "none", src: null },
    groupLabel: CERT_LABELS[c.group] ?? c.group,
  }));
  const groups = (Object.keys(CERT_LABELS) as CertGroup[])
    .map((g) => ({
      label: CERT_LABELS[g],
      items: views
        .filter((c) => c.group === g)
        // Official badge art first, then newest.
        .sort((a, b) => Number(b.art.kind === "badge") - Number(a.art.kind === "badge") || (b.issued ?? "").localeCompare(a.issued ?? "")),
    }))
    .filter((g) => g.items.length > 0);
  const counts = new Map<string, number>();
  for (const c of certifications) counts.set(c.issuer, (counts.get(c.issuer) ?? 0) + 1);
  const topIssuers = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2);
  return { groups, total: certifications.length, topIssuers };
}

// ---------- skills / brand icons ----------
type SimpleIcon = { slug: string; title: string; path: string; hex: string };
const iconBySlug = new Map<string, SimpleIcon>();
for (const v of Object.values(simpleIcons) as unknown[]) {
  const i = v as SimpleIcon;
  if (i && typeof i === "object" && typeof i.slug === "string" && typeof i.path === "string") iconBySlug.set(i.slug, i);
}

export function getBrand(slug: string | null | undefined): Icon | null {
  if (!slug) return null;
  const i = iconBySlug.get(slug);
  return i ? { path: i.path, hex: `#${i.hex}`, title: i.title } : null;
}

export function getSkills(): SkillGroupView[] {
  return skills.map((g) => ({ group: g.group, items: g.items.map((it) => ({ name: it.name, icon: getBrand(it.icon) })) }));
}

// ---------- lobby wall ----------
export function getWall(): { desktop: WallTile[]; mobile: WallTile[]; atlas: { desktop: WallAtlas; mobile: WallAtlas } | null } {
  return { desktop: media.wall?.desktop ?? [], mobile: media.wall?.mobile ?? [], atlas: media.wall?.atlas ?? null };
}
