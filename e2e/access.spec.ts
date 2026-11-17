import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { E2E_OWNER_EMAIL, E2E_WEB_URL } from "../playwright.config";
import { createPages, loginAs, purpleTextElements, resetPages, uniqueEmail } from "./helpers";

// Fase 4C: daftar akun yang boleh masuk. Membuat halaman di workspace bersama, jadi proyeknya
// menunggu proyek "share" dan test di file ini berjalan bergantian.
test.describe.configure({ mode: "default" });

const accessPage = (page: Page) => page.getByRole("heading", { name: "Kelola akses" });
const loginAlert = (page: Page) => page.getByRole("alert");

async function newBrowser(browser: Browser) {
  const context = await browser.newContext({ baseURL: E2E_WEB_URL });
  return { context, page: await context.newPage() };
}

async function openAccessPage(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: /^Menu akun/ }).click();
  await page.getByRole("menuitem", { name: "Kelola akses" }).click();
  await expect(accessPage(page)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Lokasi" })).toContainText("Kelola akses");
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, "Pemilik Workspace", E2E_OWNER_EMAIL);
  await resetPages(page);
});

test("owner menambahkan email dari halaman Kelola akses, lalu akun itu bisa masuk", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("anggota-baru");
  await openAccessPage(page);

  await page.getByLabel("Tambah email").fill(`Anggota Baru <${email}>\nbukan-email`);
  await page.getByRole("button", { name: "Tambahkan" }).click();
  await expect(page.locator("[data-sonner-toast]").first()).toContainText("1 email ditambahkan");
  // Masukan yang bukan email dilaporkan dan dibiarkan di kotak untuk diperbaiki.
  await expect(page.getByRole("alert")).toContainText("bukan-email");
  await expect(page.getByLabel("Tambah email")).toHaveValue("bukan-email");
  const row = page.locator(`[data-access-email="${email}"]`);
  await expect(row).toContainText("Belum pernah masuk");
  await expect(page.locator(`[data-access-email="${E2E_OWNER_EMAIL}"]`)).toContainText("Pemilik");

  const member = await newBrowser(browser);
  try {
    await loginAs(member.page, "Anggota Baru", email, { allowed: false });
    await member.page.goto("/");
    await expect(
      member.page.getByRole("heading", { name: "Selamat datang, Anggota" }),
    ).toBeVisible();
    // Anggota biasa tidak melihat menu Kelola akses, dan halamannya menolak.
    await member.page.getByRole("button", { name: /^Menu akun/ }).click();
    await expect(member.page.getByRole("menuitem", { name: "Kelola akses" })).toHaveCount(0);
    await member.page.keyboard.press("Escape");
    await member.page.goto("/pengaturan/akses");
    await expect(member.page.getByText("Halaman ini khusus pemilik workspace.")).toBeVisible();
  } finally {
    await member.context.close();
  }

  await page.reload();
  await expect(row).toContainText("Anggota Baru");
  await expect(row).toContainText("Terakhir masuk");
});

test("akun yang tidak terdaftar tidak bisa memakai aplikasi", async ({ browser }) => {
  const stranger = await newBrowser(browser);
  try {
    await loginAs(stranger.page, "Orang Asing", uniqueEmail("asing"), { allowed: false });
    await stranger.page.goto("/");
    await expect(stranger.page).toHaveURL(/\/login\?error=access_revoked/);
    await expect(loginAlert(stranger.page)).toContainText(
      "Aksesmu ke Infinite Notion sudah dicabut",
    );
    // Sesinya sudah dihapus: tetap di halaman masuk setelah dimuat ulang.
    await stranger.page.goto("/");
    await expect(stranger.page).toHaveURL(/\/login/);
  } finally {
    await stranger.context.close();
  }
});

test("penolakan dari Google menampilkan pesan belum didaftarkan", async ({ browser }) => {
  const visitor = await newBrowser(browser);
  try {
    await visitor.page.goto("/login?error=account_not_registered");
    await expect(loginAlert(visitor.page)).toHaveText(
      "Akun Google ini belum didaftarkan. Minta pemilik workspace menambahkan emailmu.",
    );
  } finally {
    await visitor.context.close();
  }
});

test("menghapus email langsung mengeluarkan akun itu, termasuk dari editor yang terbuka", async ({
  page,
  browser,
}) => {
  const ids = await createPages(page, "Rapat bersama");
  const email = uniqueEmail("dikeluarkan");

  const member = await newBrowser(browser);
  try {
    await loginAs(member.page, "Akan Dikeluarkan", email);
    await member.page.goto(`/p/${ids["Rapat bersama"]}`);
    await expect(member.page.locator("[data-sync-status]")).toHaveAttribute(
      "data-sync-status",
      "saved",
    );
    await member.page.locator(".bn-editor").click();
    await member.page.keyboard.type("Catatan sebelum dikeluarkan.");
    await expect(member.page.locator("[data-sync-status]")).toHaveAttribute(
      "data-sync-status",
      "saved",
    );

    await openAccessPage(page);
    await page
      .locator(`[data-access-email="${email}"]`)
      .getByRole("button", { name: `Hapus akses: ${email}` })
      .click();
    await page
      .getByRole("alertdialog", { name: "Hapus akses?" })
      .getByRole("button", { name: "Hapus akses" })
      .click();
    await expect(page.locator(`[data-access-email="${email}"]`)).toHaveCount(0);

    // Tanpa melakukan apa pun, browser anggota itu terlempar ke halaman masuk.
    await expect(member.page).toHaveURL(/\/login\?error=access_revoked/, { timeout: 15_000 });
    await expect(loginAlert(member.page)).toContainText("Aksesmu ke Infinite Notion sudah dicabut");
    // Salinan lokal dokumen ikut dibuang dari perangkat itu.
    await expect
      .poll(() =>
        member.page.evaluate(async () =>
          (await indexedDB.databases())
            .map((db) => db.name ?? "")
            .filter((name) => name.startsWith("infinite-notion:doc:")),
        ),
      )
      .toEqual([]);
  } finally {
    await member.context.close();
  }
});

test("halaman Kelola akses lolos pemeriksaan aksesibilitas di tema terang dan gelap", async ({
  page,
}) => {
  await openAccessPage(page);
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((value) => localStorage.setItem("infinite-notion:theme", value), theme);
    await page.reload();
    await expect(accessPage(page)).toBeVisible();
    await expect(page.locator(`[data-access-email="${E2E_OWNER_EMAIL}"]`)).toBeVisible();
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(
      results.violations.map((violation) => `${violation.id}: ${violation.nodes[0]?.target}`),
      theme,
    ).toEqual([]);
    expect(await purpleTextElements(page)).toEqual([]);
  }
});
