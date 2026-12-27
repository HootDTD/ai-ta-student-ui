import { defineConfig, devices } from "@playwright/test";
import { MOCK_URL } from "./tests/e2e/support/mock";

const chrome = { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } };

const APP_URL = "http://127.0.0.1:3001";

export default defineConfig({
  testDir: "tests/e2e",
  outputDir: "test-results/e2e",
  forbidOnly: Boolean(process.env.CI),
  // Every page shares one mock backend, and its switches and reset are global.
  workers: 1,
  reporter: "list",
  use: { baseURL: APP_URL, trace: "retain-on-failure" },
  webServer: [
    { command: "node scripts/dev/mock/mock-backend.mjs", url: `${MOCK_URL}/health`, env: { MOCK_SPEED: "0", MOCK_LOG: "0" } },
    {
      command: "npm run build && npm run start -- -p 3001",
      url: APP_URL,
      timeout: 300_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: MOCK_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "mock-anon-key",
        AI_TA_API_BASE_URL: MOCK_URL,
      },
    },
  ],
  projects: [
    { name: "chromium", testIgnore: ["review/**", "fullstack/**"], use: chrome },
    // Screenshots of every state for a person to judge, in test-results/review/. It asserts nothing about looks.
    { name: "review", testMatch: "review/*.spec.ts", use: chrome },
  ],
});
