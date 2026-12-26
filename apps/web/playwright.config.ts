import { defineConfig, devices } from "@playwright/test";

// End-to-end tests run against a real stack: the API on a seeded database
// (`pnpm seed`) and the web app. Locally: `pnpm seed`, `pnpm dev`, then
// `pnpm test:e2e`. CI starts both servers itself (.github/workflows/ci.yml).
// Specs share one seeded school and some of them change it, so they run in
// one worker, in file order.
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"] },
      testIgnore: /responsive\.spec\.ts/,
    },
    {
      name: "phone",
      use: { ...devices["Pixel 7"] },
      testMatch: /responsive\.spec\.ts/,
    },
  ],
});
