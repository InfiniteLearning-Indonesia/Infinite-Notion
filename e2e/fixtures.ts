import { type BrowserContext, test as base, expect } from "@playwright/test";

// Semua spec mengimpor `test` dan `expect` dari sini, bukan langsung dari @playwright/test,
// supaya penjaga di bawah ikut berjalan di setiap test.
export * from "@playwright/test";

/** Pesan konsol Chromium saat sesuatu ditolak Content Security Policy. */
const CSP_VIOLATION = /Content Security Policy/i;

/**
 * Penjaga CSP (langkah 4D.2): test gagal jika browser melaporkan pelanggaran CSP, di konteks
 * bawaan maupun di konteks yang dibuat test sendiri lewat `browser.newContext()` (test dua
 * pengguna, tamu link view). CSP hanya ada di hasil build, jadi penjaga ini bermakna di
 * `E2E_PREVIEW=1`; di dev server tidak ada yang bisa dilanggar.
 */
export const test = base.extend<{ cspGuard: undefined }>({
  cspGuard: [
    async ({ context, browser }, use) => {
      const violations: string[] = [];
      const watch = (target: BrowserContext) => {
        target.on("console", (message) => {
          if (message.type() === "error" && CSP_VIOLATION.test(message.text())) {
            violations.push(message.text());
          }
        });
      };
      watch(context);

      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (...args: Parameters<typeof newContext>) => {
        const created = await newContext(...args);
        watch(created);
        return created;
      };
      try {
        await use(undefined);
      } finally {
        browser.newContext = newContext;
      }
      expect(violations, "pelanggaran Content Security Policy").toEqual([]);
    },
    { auto: true },
  ],
});
