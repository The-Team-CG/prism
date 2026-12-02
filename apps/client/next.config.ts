import path from "node:path";
import type { NextConfig } from "next";

const serviceMode = process.env.PRISM_VERCEL_SERVICES === "1";
const basePath = "";

const nextConfig: NextConfig = {
  ...(process.env.PRISM_PUBLIC_HOST ? { allowedDevOrigins: [process.env.PRISM_PUBLIC_HOST] } : {}),
  ...(process.env.PRISM_NEXT_DIST_DIR ? { distDir: process.env.PRISM_NEXT_DIST_DIR } : {}),
  // Browser acceptance builds skip the type check; `typecheck` and the deployment build run it on the same source.
  ...(process.env.PRISM_NEXT_SKIP_TYPECHECK === "1" ? { typescript: { ignoreBuildErrors: true } } : {}),
  basePath,
  ...(serviceMode ? { env: { NEXT_PUBLIC_API_URL: "", NEXT_PUBLIC_PORTAL_BASE_PATH: basePath, NEXT_PUBLIC_CLIENT_PORTAL_URL: "/", NEXT_PUBLIC_SUPPLIER_PORTAL_URL: "/supplier", NEXT_PUBLIC_GUEST_PORTAL_URL: "/guest", NEXT_PUBLIC_EVENT_PORTAL_URL: "/event" } } : {}),
  ...(process.env.PRISM_DOCKER_STANDALONE === "1" ? { output: "standalone" as const } : {}),
  outputFileTracingRoot: path.join(__dirname, "../.."),
  transpilePackages: ["@prism/ui", "@prism/tokens", "@prism/api-client", "@prism/types", "@prism/portal-query", "three", "@pascal-app/core", "@pascal-app/viewer", "@pascal-app/editor", "@pascal-app/nodes"],
  async redirects() {
    return [
      { source: "/dashboard/events/:eventId/preferences", destination: "/dashboard/events/:eventId/briefing", permanent: true },
      { source: "/dashboard/events/:eventId/schedule", destination: "/dashboard/events/:eventId/progress", permanent: true },
    ];
  },
};

export default nextConfig;
