import { defineConfig, devices } from "@playwright/test";

const railwayBaseUrl = "https://fel-sekka-production.up.railway.app";
const localBaseUrl = process.env.PLAYWRIGHT_LOCAL_URL ?? "http://localhost:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  outputDir: "test-results",
  timeout: 30_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "local",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: localBaseUrl,
      },
    },
    {
      name: "railway",
      use: {
        ...devices["Desktop Chrome"],
        baseURL: railwayBaseUrl,
      },
    },
  ],
  webServer: process.env.PLAYWRIGHT_BASE_URL
    ? undefined
    : {
        command: "npm run dev",
        url: localBaseUrl,
        reuseExistingServer: true,
        timeout: 120_000,
      },
});
