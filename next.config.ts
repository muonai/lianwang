import type { NextConfig } from "next";

const config: NextConfig = {
  // The container image is built with NEXT_OUTPUT=standalone (see Dockerfile).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // The end-to-end tests build into their own folder so they never disturb a running dev server.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  // AGENTS.md is ours; it already points agents at the bundled Next.js docs. No upgrade
  // prompts during dev or build either: `npm audit` is how we learn about advisories.
  agentRules: false,
  experimental: { serverActions: { bodySizeLimit: "6mb" }, agentUpgrade: false },
};

export default config;
