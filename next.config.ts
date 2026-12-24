import type { NextConfig } from "next";

// Static export: Vercel and GitHub Pages both serve the `out/` folder at the root (no basePath).
// NEXT_DIST_DIR lets parallel builder agents run separate dev servers without sharing `.next`.
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  distDir: process.env.NEXT_DIST_DIR ?? ".next",
};

export default nextConfig;
