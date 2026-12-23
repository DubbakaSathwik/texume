import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export", // a folder of plain files for a Render Static Site
  trailingSlash: true,
  turbopack: { root: import.meta.dirname },
};

export default config;
