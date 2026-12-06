import type { MetadataRoute } from "next";
import { getProjects } from "@/lib/content";

export const dynamic = "force-static";

const BASE = "https://arvindvivek.github.io";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${BASE}/`, priority: 1 },
    { url: `${BASE}/work/`, priority: 0.8 },
    ...getProjects().map((p) => ({ url: `${BASE}/work/${p.slug}/`, priority: 0.6 })),
  ];
}
