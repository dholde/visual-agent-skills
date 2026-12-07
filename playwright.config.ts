import { defineConfig } from "@playwright/test";

/**
 * Browser tests of the UI. They use the installed Google Chrome (no browser
 * download) and start their servers on their own:
 * - "sample": the Vite dev server with the bundled sample (everything but server.spec.ts)
 * - "server": the built `vr` server with e2e/fixtures/sample-review.json (server.spec.ts)
 */
const samplePort = 4318;
const serverPort = 4319;
export const E2E_TOKEN = "e2e-token";

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    channel: "chrome",
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "sample",
      testIgnore: /server\.spec\.ts/,
      use: { baseURL: `http://127.0.0.1:${samplePort}` },
    },
    {
      name: "server",
      testMatch: /server\.spec\.ts/,
      use: { baseURL: `http://127.0.0.1:${serverPort}` },
    },
  ],
  webServer: [
    {
      command: `npx vite --host 127.0.0.1 --port ${samplePort} --strictPort`,
      url: `http://127.0.0.1:${samplePort}`,
      reuseExistingServer: !process.env.CI,
    },
    {
      // Builds the UI and vr, then runs the server in the foreground on a
      // fresh copy of the sample review in dist/e2e/ (its session.json and
      // server.json land there too). Never reused, so every run starts clean.
      command: [
        "npx vite build --logLevel warn",
        "node scripts/build-server.mjs",
        "rm -rf dist/e2e",
        "mkdir -p dist/e2e/review",
        "cp e2e/fixtures/sample-review.json dist/e2e/review/review.json",
        `node dist/vr.mjs serve --foreground --root dist/e2e --review dist/e2e/review/review.json --port ${serverPort} --token ${E2E_TOKEN}`,
      ].join(" && "),
      url: `http://127.0.0.1:${serverPort}`,
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
