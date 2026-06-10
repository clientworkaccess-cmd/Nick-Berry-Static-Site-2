import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Pin the workspace root to this project (a parent lockfile exists higher up).
  turbopack: { root: process.cwd() },
  // Static export — produces a fully static /out folder (no Node server needed).
  output: "export",
  // Webflow uses extensionless, no-trailing-slash URLs (e.g. /about). Match exactly for SEO.
  trailingSlash: false,
  // We serve the original Webflow .webp/srcset assets verbatim; no Next image optimization.
  images: { unoptimized: true },
};

export default nextConfig;
