import { defineConfig } from "@playwright/test";

import { WEB_PORT } from "./tests/browser/ports.mjs";

const inCi = Boolean(process.env.CI);
const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true };

export default defineConfig({
  testDir: "./tests/browser",
  testMatch: "*.spec.mjs",
  outputDir: "./test-results",
  fullyParallel: true,
  // GitHub's runners for public repositories have four cores too.
  workers: 4,
  forbidOnly: inCi,
  retries: inCi ? 1 : 0,
  // "list" names every retry, so a test that only passed the second time shows up as flaky.
  reporter: inCi ? [["list"], ["github"]] : "list",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    browserName: "chromium",
    colorScheme: "light",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    { name: "phone", use: phone },
    { name: "desktop", testMatch: ["pages.spec.mjs", "rounding.spec.mjs"], use: { viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: "node tests/browser/servers.mjs",
    url: `http://127.0.0.1:${WEB_PORT}/`,
    timeout: 60_000,
    gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
  },
});
