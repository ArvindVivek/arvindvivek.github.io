import type { NextConfig } from "next";

// Static export: GitHub Pages serves the `out/` folder as-is (user site, so no basePath).
const nextConfig: NextConfig = {
  output: "export",
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default nextConfig;
