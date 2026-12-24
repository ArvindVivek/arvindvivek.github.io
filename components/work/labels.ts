// Singular labels for one project (lib/content KIND_LABELS are plural, for filters and covers).
import type { ProjectKind, ProjectStatus } from "@/lib/content-types";

export const KIND_ONE: Record<ProjectKind, string> = {
  company: "Company", product: "Product", hackathon: "Hackathon build", kitchenlabs: "Kitchen Labs app",
  research: "Research", oss: "Open source", school: "School project", early: "Early work",
};

export const STATUS_LABEL: Record<ProjectStatus, string> = {
  live: "Live", shipped: "Shipped", archived: "Archived", "in-progress": "In progress", "coming-soon": "Coming soon",
};
