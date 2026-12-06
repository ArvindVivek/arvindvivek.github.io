// A project's framed art (DESIGN.md §3, §4): the 640px thumb on walls and grids, the full cover on
// the detail hero. No art: Frame falls back to GeneratedCover. The shared `work-<slug>` view-transition
// name lets a card morph into its detail hero; pass vt={false} for duplicates on the same page.
import type { ProjectView } from "@/lib/content";
import type { FrameProps } from "@/lib/contracts";
import Frame from "@/components/ui/Frame";

/** The fields a frame needs, so client lists can ship slim project objects. */
export type FrameProject = Pick<ProjectView, "slug" | "name" | "accent" | "kindLabel" | "href" | "thumb" | "cover">;

/** A slim card for client components (walls, strips, the /work/ grid). */
export type ProjectCard = FrameProject &
  Pick<ProjectView, "tagline" | "year" | "kind" | "rank" | "studioCategory">;

export function toCard(p: ProjectView): ProjectCard {
  const { slug, name, accent, kindLabel, href, thumb, cover, tagline, year, kind, rank, studioCategory } = p;
  return { slug, name, accent, kindLabel, href, thumb, cover, tagline, year, kind, rank, studioCategory };
}

export interface ProjectFrameProps {
  project: FrameProject;
  /** "thumb" for walls and grids, "cover" for the detail hero. */
  use?: "thumb" | "cover";
  ratio?: FrameProps["ratio"];
  sizes: string;
  /** Link to the project page (default true). */
  link?: boolean;
  /** Carry the shared view-transition name (default true). */
  vt?: boolean;
  priority?: boolean;
  cursorLabel?: string;
  className?: string;
}

export function vtNameFor(slug: string): string {
  return `work-${slug}`;
}

export default function ProjectFrame({
  project, use = "thumb", ratio = "16/10", sizes, link = true, vt = true, priority, cursorLabel, className,
}: ProjectFrameProps) {
  const media = use === "cover" ? project.cover : (project.thumb ?? project.cover);
  return (
    <Frame
      media={media}
      fallback={{ name: project.name, accent: project.accent, kindLabel: project.kindLabel }}
      ratio={ratio}
      href={link ? project.href : undefined}
      vtName={vt ? vtNameFor(project.slug) : undefined}
      sizes={sizes}
      priority={priority}
      accent={project.accent}
      cursorLabel={cursorLabel}
      className={className}
    />
  );
}
