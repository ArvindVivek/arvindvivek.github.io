import type { MetadataRoute } from "next";
import { getProjects } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: `${SITE_URL}/`, priority: 1 },
    { url: `${SITE_URL}/work/`, priority: 0.8 },
    ...getProjects().map((p) => ({ url: `${SITE_URL}/work/${p.slug}/`, priority: 0.6 })),
  ];
}
