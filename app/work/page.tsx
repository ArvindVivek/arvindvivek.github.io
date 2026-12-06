import type { Metadata } from "next";
import { getProjects, KIND_LABELS } from "@/lib/content";
import WorkIndex from "@/components/work/WorkIndex";
import { toCard } from "@/components/work/ProjectFrame";

export const metadata: Metadata = {
  title: "All work",
  description: "Every project Arvind Vivekanandan has built: companies, products, hackathon builds, Kitchen Labs apps, research and school work.",
  alternates: { canonical: "/work/" },
};

export default function WorkPage() {
  const projects = getProjects();
  return (
    <div className="container-x pb-[var(--room-pad)] pt-[calc(56px+clamp(40px,8vh,96px))]">
      <header className="mb-10 flex items-end justify-between gap-6 md:mb-14">
        <h1 className="room-title text-ink">All work</h1>
        <p className="label shrink-0 pb-2 text-ink-3">{projects.length} projects</p>
      </header>
      <WorkIndex projects={projects.map(toCard)} kindOrder={Object.keys(KIND_LABELS)} />
    </div>
  );
}
