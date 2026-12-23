import { defineConfig } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    deviceScaleFactor: process.env.SHOTS ? 2 : 1,
  },
  projects: [
    { name: "web", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  webServer: {
    command: "node scripts/serve.mjs", // the built site, so run "npm run build" first
    env: { PORT: String(port) },
    port,
    reuseExistingServer: false,
  },
});
