import { defineConfig, devices } from "@playwright/test";
import { testDatabaseUrl } from "./tests/test-database";

const PORT = 3177;
const url = testDatabaseUrl();

/** Drives the built app in Chrome: run `npm run build` first. Empties the test database. */
export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results",
  globalSetup: "./tests/e2e/setup.ts",
  workers: 2, // more than this starves an ordinary laptop; tests within a file run in order, because they share one farm
  timeout: 90_000,
  expect: { timeout: 10_000 },
  use: { ...devices["Pixel 7"], viewport: { width: 360, height: 740 }, channel: "chrome", baseURL: `http://localhost:${PORT}`, trace: "retain-on-failure" },
  webServer: {
    command: "node dist/server/server.js",
    url: `http://localhost:${PORT}/privacy`,
    env: { NODE_ENV: "production", PORT: String(PORT), DATABASE_URL: url, DIRECT_URL: url, LOG_LEVEL: "warn", MAIL_HOST: "", MAIL_USERNAME: "", MAIL_PASSWORD: "" },
  },
});
