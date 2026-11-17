import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig, devices } from "@playwright/test";

// Port khusus e2e, berbeda dari dev (5173/3001), supaya tidak pernah memakai server dev
// yang tidak punya endpoint login test.
export const E2E_WEB_PORT = 5174;
export const E2E_API_PORT = 3101;
export const E2E_WEB_URL = `http://localhost:${E2E_WEB_PORT}`;
export const E2E_API_URL = `http://localhost:${E2E_API_PORT}`;
export const E2E_COLLAB_PORT = 3102;
export const E2E_COLLAB_URL = `ws://localhost:${E2E_COLLAB_PORT}`;
/** Batas unggahan di server e2e, sengaja kecil supaya penolakan berkas besar mudah diuji. */
export const E2E_MAX_UPLOAD_MB = 1;
/** Satu-satunya owner workspace di e2e (yang boleh membuat link view). */
export const E2E_OWNER_EMAIL = "pemilik-e2e@contoh.id";

// E2E_PREVIEW=1 menjalankan test di atas hasil build produksi, bukan dev server. Dipakai
// untuk mengukur performa: build dev React jauh lebih lambat dan angkanya menyesatkan.
const usePreview = process.env.E2E_PREVIEW === "1";
const webCommand = usePreview
  ? `bun run build && bun run preview --port ${E2E_WEB_PORT} --strictPort`
  : `bun run dev --port ${E2E_WEB_PORT} --strictPort`;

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
  // `pages.spec.ts`, `editor.spec.ts`, dan `polish.spec.ts` berbagi satu workspace dan
  // mengosongkan halamannya, jadi tidak boleh berjalan bersamaan: masing-masing menunggu yang
  // sebelumnya selesai. File lain tetap paralel.
  projects: [
    {
      name: "chromium",
      testIgnore: [
        /pages\.spec\.ts/,
        /editor\.spec\.ts/,
        /polish\.spec\.ts/,
        /share\.spec\.ts/,
        /access\.spec\.ts/,
      ],
      use: { ...devices["Desktop Chrome"] },
    },
    { name: "halaman", testMatch: /pages\.spec\.ts/, use: { ...devices["Desktop Chrome"] } },
    {
      name: "editor",
      testMatch: /editor\.spec\.ts/,
      dependencies: ["halaman"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "polish",
      testMatch: /polish\.spec\.ts/,
      dependencies: ["editor"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "share",
      testMatch: /share\.spec\.ts/,
      dependencies: ["polish"],
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "access",
      testMatch: /access\.spec\.ts/,
      dependencies: ["share"],
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: [
    {
      // Backend sungguhan (API dan collab) dalam NODE_ENV=test di atas database test yang
      // dikosongkan.
      // Butuh repo backend di ../backend dan TEST_DATABASE_URL di ../backend/.env.
      command: "bun run start:e2e",
      cwd: "../backend",
      url: `${E2E_API_URL}/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        API_PORT: String(E2E_API_PORT),
        COLLAB_PORT: String(E2E_COLLAB_PORT),
        API_URL: E2E_API_URL,
        WEB_ORIGIN: E2E_WEB_URL,
        // Berkas unggahan test tidak boleh bercampur dengan berkas dev.
        FILES_DIR: join(tmpdir(), "infinite-notion-e2e-files"),
        MAX_UPLOAD_MB: String(E2E_MAX_UPLOAD_MB),
        OWNER_EMAILS: E2E_OWNER_EMAIL,
      },
    },
    {
      command: webCommand,
      url: E2E_WEB_URL,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_API_URL: E2E_API_URL,
        VITE_COLLAB_URL: E2E_COLLAB_URL,
        // Cache dependency terpisah dari dev server (node_modules/.vite).
        VITE_CACHE_DIR: "node_modules/.vite-e2e",
      },
    },
  ],
});
