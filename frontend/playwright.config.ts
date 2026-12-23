import { defineConfig } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 60_000,
  forbidOnly: Boolean(process.env.CI),
  use: {
    actionTimeout: 10_000,
    baseURL: `http://localhost:${port}`,
    trace: "retain-on-failure",
    deviceScaleFactor: process.env.SHOTS ? 2 : 1,
  },
  projects: [
    { name: "web", use: { viewport: { width: 1280, height: 800 } } },
    { name: "phone", use: { viewport: { width: 390, height: 844 }, hasTouch: true } },
  ],
  // First: scripts/test-services.sh start, then npm run build:local
  webServer: [
    {
      command: "node scripts/serve.mjs",
      env: { PORT: String(port) },
      port,
      reuseExistingServer: false,
    },
    { command: "node e2e/fake-ai.mjs", port: 8200, reuseExistingServer: false },
    {
      command: "bash ../scripts/e2e-backend.sh",
      url: "http://localhost:8000/health",
      timeout: 60_000,
      reuseExistingServer: false,
    },
  ],
});
