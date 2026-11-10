import { defineConfig, devices } from "@playwright/test";

const FRONTEND = "http://localhost:5173";
const BACKEND = "http://localhost:3000";

// The Rails API runs in its `test` env against a dedicated sqlite file, so the
// e2e run never touches the development database or the one rspec uses.
const backendEnv = {
  RAILS_ENV: "test",
  DATABASE_URL: "sqlite3:storage/e2e.sqlite3",
};

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: process.env.CI ? "html" : "list",
  use: {
    baseURL: FRONTEND,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "bin/rails server -p 3000",
      cwd: "../backend",
      env: backendEnv,
      url: `${BACKEND}/up`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      // MODE=test points the SPA at the Rails server on :3000.
      command: "npx vite --mode test --port 5173 --strictPort",
      url: FRONTEND,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
  ],
});
