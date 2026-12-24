// Build-time content API. The ONLY module that imports content/*.json, simple-icons and
// lib/generated/media.json. Import values from it in server components only; client files take types.
import * as simpleIcons from "simple-icons";
import type { Award, Certification, Education, Experience, ExperienceCategory, Media, Placement, Profile, Project, SkillGroup, Studio, Volunteer } from "./content-types";

import profileJson from "@/content/profile.json";
import experienceJson from "@/content/experience.json";
import educationJson from "@/content/education.json";
import certificationsJson from "@/content/certifications.json";
import awardsJson from "@/content/awards.json";
import volunteerJson from "@/content/volunteer.json";
import skillsJson from "@/content/skills.json";
import projectsJson from "@/content/projects.json";
import studioJson from "@/content/studio.json";
import mediaJson from "@/lib/generated/media.json";

// ---------- derived types ----------
/** One bar on a timeline, with everything its detail pane shows. */
export type TimelineItem = {
  id: string; title: string; logo: string | null; href: string | null; meta: string;
  start: number; end: number; // decimal years, end exclusive
  label: string;
  blocks: { heading: string; when: string; text: string; bullets: string[] }[];
  courses: string[];
};
export type TimelineGroup = { label: string; items: TimelineItem[] };
export type ProjectView = Project & { thumb: Media | null; note: string | null; when: string };
export type ProjectGroup = { label: string; items: ProjectView[] };
export type HonorView = { id: string; mark: string; title: string; sub: string; image: string | null; href: string | null; top: boolean };
export type HonorGroup = { label: string; items: HonorView[] };
export type Icon = { path: string; title: string };
export type SkillGroupView = { group: string; items: { name: string; icon: Icon | null }[] };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// ---------- dates ----------
export function formatYM(ym: string | null | undefined): string {
  if (!ym) return "";
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(ym);
  if (!m) return ym;
  return m[2] ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : m[1];
}

export function formatRange(start: string | null, end: string | null): string {
  const a = formatYM(start);
  const b = start && !end ? "Now" : formatYM(end);
  return a && b && a !== b ? `${a} – ${b}` : a || b;
}

/** "2024-11" as a decimal year. An end date covers its whole month, or its whole year when it has no month. */
export function toYear(ym: string, edge: "start" | "end"): number {
  const [y, m] = ym.split("-").map(Number);
  if (!m) return edge === "start" ? y : y + 1;
  return y + (m - (edge === "start" ? 1 : 0)) / 12;
}

const now = new Date();
const NOW = now.getFullYear() + (now.getMonth() + 1) / 12;

type Dated = { start: string | null; end: string | null };
function span(roles: Dated[]): { start: number; end: number; label: string } {
  const starts = roles.map((r) => r.start).filter((s): s is string => !!s).sort();
  if (!starts.length) throw new Error("timeline entry without a start date");
  const open = roles.some((r) => r.start && !r.end);
  const end = open ? null : (roles.map((r) => r.end).filter((s): s is string => !!s).sort().at(-1) ?? null);
  return { start: toYear(starts[0], "start"), end: end ? toYear(end, "end") : NOW, label: formatRange(starts[0], end) };
}

const newestFirst = (a: TimelineItem, b: TimelineItem) => b.end - a.end || b.start - a.start;

// ---------- profile ----------
export const getProfile = (): Profile => profileJson;
export const getStudio = (): Studio => studioJson;

// ---------- experience ----------
const EXPERIENCE_GROUPS: { label: string; cats: ExperienceCategory[] }[] = [
  { label: "Internships", cats: ["work"] },
  { label: "Startups and VC", cats: ["founder", "venture"] },
  { label: "Berkeley", cats: ["research", "teaching", "leadership", "club"] },
  { label: "Early", cats: ["early"] },
];

export function getExperience(): TimelineGroup[] {
  const all = experienceJson as Experience[];
  const view = (e: Experience): TimelineItem => ({
    id: e.id, title: e.org, logo: e.logo, href: e.orgUrl, meta: e.location, ...span(e.roles), courses: [],
    blocks: e.roles.map((r) => ({ heading: r.title, when: formatRange(r.start, r.end), text: r.summary, bullets: r.highlights })),
  });
  return [
    { label: "Main roles", items: all.filter((e) => e.featured).map(view).sort(newestFirst) },
    ...EXPERIENCE_GROUPS.map((g) => ({
      label: g.label,
      items: all.filter((e) => !e.featured && g.cats.includes(e.category)).map(view).sort(newestFirst),
    })),
  ];
}

// ---------- education and volunteering ----------
export function getEducation(): TimelineItem[] {
  return (educationJson as Education[]).map((e) => ({
    id: e.id, title: e.school, logo: e.logo, href: null, meta: e.gpa ? `GPA ${e.gpa}` : "", ...span([e]), courses: e.coursework,
    blocks: [{ heading: e.field, when: e.degree, text: "", bullets: e.highlights }],
  }));
}

export function getVolunteer(): TimelineItem[] {
  return (volunteerJson as Volunteer[])
    .map((v) => ({
      id: v.id, title: v.org, logo: v.logo, href: null, meta: "", ...span([v]), courses: [],
      blocks: [{ heading: v.role, when: formatRange(v.start, v.end), text: v.summary, bullets: [] }],
    }))
    .sort(newestFirst);
}

// ---------- projects ----------
const projects: ProjectView[] = (projectsJson as Project[])
  .map((p) => ({
    ...p,
    thumb: (mediaJson.thumbs as Record<string, Media>)[p.slug] ?? p.cover,
    note: p.kind === "hackathon" ? (p.hackathon?.event ?? null) : p.status === "coming-soon" ? "Coming soon" : null,
    when: p.kind === "hackathon" ? formatYM(p.hackathon?.date) : "",
  }))
  .sort((a, b) => a.rank - b.rank || b.year - a.year);

export const getProjects = (): ProjectView[] => projects;

/** The hand-picked Kitchen Labs apps; the studio's own site lists the rest. */
export const getStudioApps = (): ProjectView[] => projects.filter((p) => p.kind === "kitchenlabs");

export function getHackathonGroups(): ProjectGroup[] {
  const hacks = projects.filter((p) => p.kind === "hackathon");
  const year = (p: ProjectView) => Number(p.hackathon!.date.slice(0, 4));
  const byDate = (a: ProjectView, b: ProjectView) => b.hackathon!.date.localeCompare(a.hackathon!.date) || a.rank - b.rank;
  const rest = hacks.filter((p) => !p.award).sort(byDate);
  return [
    { label: "Winners", items: hacks.filter((p) => p.award).sort(byDate) },
    { label: "2026", items: rest.filter((p) => year(p) >= 2026) },
    { label: "2023 to 2025", items: rest.filter((p) => year(p) >= 2023 && year(p) < 2026) },
    { label: "2019 to 2020", items: rest.filter((p) => year(p) < 2023) },
  ];
}

// ---------- awards and certifications ----------
const MARKS: Record<Placement, string> = {
  "1st": "1st", "2nd": "2nd", "3rd": "3rd", finalist: "Finalist", semifinalist: "Semifinalist",
  winner: "Winner", honor: "Honor", "top-percent": "Top ranked",
};

export function getHonors(): HonorGroup[] {
  const awards = [...(awardsJson as Award[])]
    .sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    .map((a): HonorView => ({
      id: a.id, mark: MARKS[a.placement], title: a.title.replace(/^(1st|2nd|3rd) Place, /, ""), sub: formatYM(a.date), image: null, href: a.link,
      top: a.placement === "1st" || a.placement === "winner",
    }));
  const certs = [...(certificationsJson as Certification[])]
    .sort((a, b) => Number(!!b.badge) - Number(!!a.badge) || (b.issued ?? "").localeCompare(a.issued ?? ""))
    .map((c): HonorView & { it: boolean } => ({
      it: c.group === "security" || c.group === "networking", id: c.id, mark: "", title: c.name, sub: [c.issuer, formatYM(c.issued)].filter(Boolean).join(", "),
      image: c.badge ?? c.issuerLogo, href: c.credentialUrl, top: false,
    }));
  return [
    { label: "Wins", items: awards.filter((a) => a.top) },
    { label: "Other awards", items: awards.filter((a) => !a.top) },
    { label: "Security and networking certificates", items: certs.filter((c) => c.it) },
    { label: "Other certificates", items: certs.filter((c) => !c.it) },
  ];
}

// ---------- skills / brand icons ----------
type SimpleIcon = { slug: string; title: string; path: string };
const iconBySlug = new Map<string, SimpleIcon>();
for (const v of Object.values(simpleIcons) as unknown[]) {
  const i = v as SimpleIcon;
  if (i && typeof i === "object" && typeof i.slug === "string" && typeof i.path === "string") iconBySlug.set(i.slug, i);
}

export function getBrand(slug: string | null | undefined): Icon | null {
  const i = slug ? iconBySlug.get(slug) : undefined;
  return i ? { path: i.path, title: i.title } : null;
}

export const getSkills = (): SkillGroupView[] =>
  (skillsJson as SkillGroup[]).map((g) => ({ group: g.group, items: g.items.map((it) => ({ name: it.name, icon: getBrand(it.icon) })) }));
