import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getBrand, getProject, getProjects } from "@/lib/content";
import ProjectDetail from "@/components/work/ProjectDetail";

export const dynamicParams = false;

export function generateStaticParams() {
  return getProjects().map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const p = getProject(slug);
  if (!p) return {};
  const images = p.cover ? [{ url: p.cover.src, width: p.cover.w, height: p.cover.h, alt: p.cover.alt }] : undefined;
  return {
    title: p.name,
    description: p.tagline,
    alternates: { canonical: p.href },
    openGraph: { title: p.name, description: p.tagline, url: p.href, ...(images ? { images } : {}) },
    twitter: images ? { card: "summary_large_image", images: images.map((i) => i.url) } : undefined,
  };
}

export default async function ProjectPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const project = getProject(slug);
  if (!project) notFound();
  const next = getProject(project.nextSlug) ?? project;
  return <ProjectDetail project={project} next={next} brands={{ github: getBrand("github"), devpost: getBrand("devpost") }} />;
}
