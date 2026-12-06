// Frozen content contract. content/*.json files are written to these shapes;
// every component reads content only through lib/content.ts, never by importing JSON directly.

export type YearMonth = string; // "YYYY-MM"

export interface Media {
  src: string; // absolute site path, e.g. "/media/projects/valvision/cover.webp"
  alt: string;
  w?: number;
  h?: number;
}

export type LinkKind = "live" | "repo" | "devpost" | "video" | "appstore" | "article" | "credential" | "other";
export interface Link {
  label: string;
  href: string;
  kind: LinkKind;
}

export interface Profile {
  name: string;
  headline: string;
  location: string;
  email: string;
  links: { github: string; linkedin: string; devpost?: string; kitchenlabs?: string };
  photo: string;
  shortBio: string;
  longBio: string;
  stats: { value: string; label: string }[];
  languages: { name: string; level: string }[];
}

export type ExperienceCategory = "work" | "founder" | "research" | "venture" | "teaching" | "leadership" | "club" | "early";
export interface Role {
  title: string;
  start: YearMonth | null;
  end: YearMonth | null; // null = present
  summary: string;
  highlights: string[];
}
export interface Experience {
  id: string;
  org: string;
  orgUrl: string | null;
  logo: string | null;
  location: string;
  category: ExperienceCategory;
  featured: boolean;
  accent: string;
  roles: Role[];
}

export interface Education {
  id: string;
  school: string;
  logo: string | null;
  degree: string;
  field: string;
  start: YearMonth | string | null;
  end: YearMonth | string | null;
  gpa: string | null;
  highlights: string[];
  coursework: string[];
}

export type CertGroup = "security" | "networking" | "software" | "business" | "other";
export interface Certification {
  id: string;
  name: string;
  issuer: string;
  issuerLogo: string | null;
  badge: string | null;
  issued: YearMonth | null;
  expires: YearMonth | null;
  credentialUrl: string | null;
  credentialId: string | null;
  group: CertGroup;
}

export type Placement = "1st" | "2nd" | "3rd" | "finalist" | "semifinalist" | "winner" | "honor" | "top-percent";
export type AwardCategory = "hackathon" | "startup" | "cyber" | "academic" | "stem" | "music" | "service" | "work";
export interface Award {
  id: string;
  title: string;
  event: string;
  org: string;
  date: string | null;
  placement: Placement;
  category: AwardCategory;
  description: string;
  link: string | null;
  image: string | null;
}

export interface Volunteer {
  id: string;
  org: string;
  logo: string | null;
  role: string;
  start: YearMonth | null;
  end: YearMonth | null;
  summary: string;
}

export interface SkillGroup {
  group: string;
  items: { name: string; icon: string | null }[]; // icon = simple-icons slug
}

export type ProjectKind = "company" | "product" | "hackathon" | "kitchenlabs" | "research" | "oss" | "school" | "early";
export type ProjectStatus = "live" | "shipped" | "archived" | "in-progress";
export interface Project {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  year: number;
  start: YearMonth | null;
  end: YearMonth | null;
  kind: ProjectKind;
  status: ProjectStatus;
  role: string;
  stack: string[];
  highlights: string[];
  award: string | null;
  hackathon: { event: string; date: YearMonth; result: string | null; devpost: string | null } | null;
  links: Link[];
  cover: Media | null;
  gallery: Media[];
  icon?: string | null; // app icon path, when the project has one
  accent: string;
  featured: boolean;
  rank: number; // 1 = most impressive
}

export interface Hackathon {
  id: string;
  name: string;
  date: YearMonth;
  location: string | null;
  result: string | null;
  projectIds: string[];
  logo: string | null;
  devpostUrl: string | null;
}

export interface Studio {
  name: string;
  tagline: string;
  url: string;
  appCount: number;
  categories: { key: string; name: string; blurb: string }[];
  blurb: string;
}
