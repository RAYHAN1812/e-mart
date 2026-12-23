import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.PORT ?? 3100);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
    // Lets sandboxes with a pre-installed Chromium run the suite without downloading browsers.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: "desktop", testIgnore: ["settings.spec.ts", "home-page.spec.ts"], use: { ...devices["Desktop Chrome"] } },
    // The landing page editor is one shared record: a second run beside the first would clear its pages.
    {
      name: "mobile",
      testIgnore: ["settings.spec.ts", "landing.spec.ts", "landing-builder.spec.ts", "home-page.spec.ts"],
      use: { ...devices["Pixel 7"] },
    },
    // Changes settings the whole shop uses, so it runs alone after the others. By itself: --project=settings --no-deps
    {
      name: "settings",
      testMatch: "settings.spec.ts",
      dependencies: ["desktop", "mobile"],
      use: { ...devices["Desktop Chrome"] },
    },
    // Changes the home page and adds a popup to every page, so it comes last. By itself: --project=home --no-deps
    {
      name: "home",
      testMatch: "home-page.spec.ts",
      dependencies: ["settings"],
      use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } },
    },
  ],
  webServer: [
    { command: "node scripts/mock-providers.mjs", port: 4010, reuseExistingServer: !process.env.CI },
    {
      command: `pnpm build && pnpm start -p ${port}`,
      port,
      reuseExistingServer: !process.env.CI,
      timeout: 240_000,
      // Couriers and history services always point at the mock, so a test can never book or look up anything real.
      // The keys share a word that appears nowhere else, so a test can see whether one ends up in a page.
      env: {
        STEADFAST_BASE_URL: "http://localhost:4010/steadfast",
        STEADFAST_API_KEY: "fake-key-steadfast",
        STEADFAST_SECRET_KEY: "fake-key-steadfast-secret",
        FRAUDCHECKER_BASE_URL: "http://localhost:4010/fraudchecker",
        FRAUDCHECKER_API_KEY: "fake-key-fraudchecker",
        PATHAO_BASE_URL: "http://localhost:4010/pathao",
      },
    },
  ],
});
