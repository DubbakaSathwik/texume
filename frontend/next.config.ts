import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { settingsProblem } from "./src/lib/settings-check";

const config: NextConfig = {
  output: "export", // a folder of plain files for a Render Static Site
  trailingSlash: true,
  turbopack: { root: import.meta.dirname },
  // Otherwise "next dev" writes AGENTS.md into the project.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default function load(phase: string): NextConfig {
  // Settings are written into the site when it is built, so a mistake must stop the build.
  const problem = phase === PHASE_PRODUCTION_BUILD ? settingsProblem(process.env) : "";
  if (problem) throw new Error(problem);
  return config;
}
