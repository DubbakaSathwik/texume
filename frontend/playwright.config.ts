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
  // First: docker build -t texume . and scripts/test-services.sh start
  webServer: [
    {
      command: "bash ../scripts/e2e-app.sh",
      url: `http://localhost:${port}/health`,
      timeout: 60_000,
      reuseExistingServer: false,
      gracefulShutdown: { signal: "SIGTERM", timeout: 15_000 },
    },
    { command: "node e2e/fake-ai.mjs", port: 8200, reuseExistingServer: false },
  ],
});
