/** Run the dashboard with Playwright's Chromium (pnpm exec playwright install chromium), reusing the local Next server when available. */

import { defineConfig } from "playwright/test";

const baseURL = `http://127.0.0.1:${process.env.PORT ?? 3000}`;

export default defineConfig({
  outputDir: "../../.cache/playwright",
  use: { baseURL },
  webServer: {
    command: "pnpm run dev",
    cwd: process.cwd(),
    // A readiness request to / gets the scores API, which needs a published snapshot.
    url: new URL("/leaderboard", baseURL).href,
    reuseExistingServer: true,
    // Let Next release its development lock before the next run.
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
