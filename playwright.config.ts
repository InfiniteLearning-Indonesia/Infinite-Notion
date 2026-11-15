import { defineConfig, devices } from "@playwright/test";

// Port khusus e2e, berbeda dari dev (5173/3001), supaya tidak pernah memakai server dev
// yang tidak punya endpoint login test.
export const E2E_WEB_PORT = 5174;
export const E2E_API_PORT = 3101;
export const E2E_WEB_URL = `http://localhost:${E2E_WEB_PORT}`;
export const E2E_API_URL = `http://localhost:${E2E_API_PORT}`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: E2E_WEB_URL,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // Backend sungguhan dalam NODE_ENV=test di atas database test yang dikosongkan.
      // Butuh repo backend di ../backend dan TEST_DATABASE_URL di ../backend/.env.
      command: "pnpm --dir ../backend start:e2e",
      url: `${E2E_API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        API_PORT: String(E2E_API_PORT),
        API_URL: E2E_API_URL,
        WEB_ORIGIN: E2E_WEB_URL,
      },
    },
    {
      command: `pnpm exec vite --port ${E2E_WEB_PORT} --strictPort`,
      url: E2E_WEB_URL,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        VITE_API_URL: E2E_API_URL,
        VITE_COLLAB_URL: "ws://localhost:3102",
      },
    },
  ],
});
