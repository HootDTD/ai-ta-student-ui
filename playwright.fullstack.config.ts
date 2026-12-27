import { defineConfig, devices } from "@playwright/test";
import { BACKEND_URL } from "./tests/e2e/fullstack/connected";

const APP_URL = "http://127.0.0.1:3001";

/** The app on the real backend with scripted models, from the sibling checkout. Its docs/architecture/inputs/_index.md says how to start the database. */
export default defineConfig({
  testDir: "tests/e2e/fullstack",
  outputDir: "test-results/fullstack",
  workers: 1,
  reporter: "list",
  use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, baseURL: APP_URL, trace: "retain-on-failure" },
  webServer: [
    {
      command: ".venv/bin/python -m uvicorn tests.e2e_server.app:app --port 8010",
      cwd: "../ai-ta-backend",
      url: `${BACKEND_URL}/openapi.json`,
      timeout: 120_000,
    },
    {
      command: "npm run build && npm run start -- -p 3001",
      url: APP_URL,
      timeout: 300_000,
      env: { NEXT_PUBLIC_SUPABASE_URL: BACKEND_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: "scripted", AI_TA_API_BASE_URL: BACKEND_URL },
    },
  ],
});
