import type { NextConfig } from "next";

const config: NextConfig = {
  // The container image is built with NEXT_OUTPUT=standalone (see Dockerfile).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // The end-to-end tests build into their own folder so they never disturb a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // AGENTS.md is ours; it already points agents at the bundled Next.js docs.
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
};

export default config;
