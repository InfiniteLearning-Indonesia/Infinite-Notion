import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";
import { E2E_API_URL, E2E_OWNER_EMAIL, E2E_WEB_URL } from "../playwright.config";
import { createPages, loginAs, purpleTextElements, resetPages, resetShareLimits } from "./helpers";

// Fase 4B: link view hanya-baca ber-password. Berbagi workspace dengan pages/editor/polish,
// jadi test di file ini berjalan bergantian dan proyeknya menunggu proyek "polish".
test.describe.configure({ mode: "default" });

const PASSWORD = "rapat-rahasia-2026";

const editor = (page: Page) => page.locator(".bn-editor");
const syncStatus = (page: Page) => page.locator("[data-sync-status]");
const shareButton = (page: Page) => page.getByRole("button", { name: /^Bagikan/ });
const shareDialog = (page: Page) => page.getByRole("dialog", { name: "Bagikan lewat link" });

/** PNG 1x1 piksel yang valid. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function expectSaved(page: Page) {
  await expect(syncStatus(page)).toHaveAttribute("data-sync-status", "saved");
}

/** Membuat link lewat API sebagai owner dan mengembalikan alamat `/s/<token>`. */
async function shareViaApi(page: Page, pageId: string, password = PASSWORD): Promise<string> {
  const res = await page.request.put(`${E2E_API_URL}/api/pages/${pageId}/share`, {
    data: { password },
  });
  expect(res.status()).toBe(200);
  return `/s/${((await res.json()) as { link: { token: string } }).link.token}`;
}

/** Browser tamu: tanpa akun, tanpa cookie apa pun. */
async function guest(browser: Browser) {
  const context = await browser.newContext({ baseURL: E2E_WEB_URL });
  const page = await context.newPage();
  return { context, page };
}

async function unlock(page: Page, password = PASSWORD) {
  await page.getByPlaceholder("Password link").fill(password);
  await page.getByRole("button", { name: "Buka", exact: true }).click();
}

let browserErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  await loginAs(page, "Pemilik Workspace", E2E_OWNER_EMAIL);
  await resetPages(page);
  await resetShareLimits(page);
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const state = await page
    .evaluate(() => ({ url: location.pathname, main: document.body.textContent?.slice(0, 300) }))
    .catch(() => null);
  console.log(`[diagnosa] ${testInfo.title}\n  keadaan: ${JSON.stringify(state)}`);
  for (const error of browserErrors.slice(0, 10)) console.log(`  ${error.slice(0, 300)}`);
});

test.describe("membagikan", () => {
  test("owner membuat link dari dialog Bagikan, lalu tombolnya menandai halaman yang dibagikan", async ({
    page,
  }) => {
    const ids = await createPages(page, "Notulen rapat");
    await page.goto(`/p/${ids["Notulen rapat"]}`);
    await expect(shareButton(page)).toHaveText("Bagikan");

    await shareButton(page).click();
    const dialog = shareDialog(page);
    await expect(dialog).toContainText("Halaman di dalamnya tidak ikut terbuka");

    // Password terlalu pendek ditolak sebelum dikirim.
    await dialog.getByLabel("Password link").fill("pendek");
    await dialog.getByRole("button", { name: "Buat link" }).click();
    await expect(dialog).toContainText("Password minimal 8 karakter.");

    await dialog.getByLabel("Password link").fill(PASSWORD);
    await dialog.getByRole("button", { name: "Buat link" }).click();
    const url = dialog.locator("[data-share-url]");
    await expect(url).toHaveValue(new RegExp(`^${E2E_WEB_URL}/s/[A-Za-z0-9_-]{43}$`));

    await page.keyboard.press("Escape");
    await expect(shareButton(page)).toHaveText("Dibagikan");
    await expect(shareButton(page)).toHaveAttribute("aria-label", "Bagikan (link view aktif)");
    expect(await purpleTextElements(page)).toEqual([]);
  });

  test("anggota yang bukan owner tidak melihat tombol Bagikan", async ({ browser }) => {
    const member = await guest(browser);
    try {
      await loginAs(member.page, "Budi Anggota");
      const ids = await createPages(member.page, "Milik bersama");
      await member.page.goto(`/p/${ids["Milik bersama"]}`);
      await expect(member.page.getByRole("textbox", { name: "Judul halaman" })).toBeVisible();
      await expect(shareButton(member.page)).toHaveCount(0);
    } finally {
      await member.context.close();
    }
  });
});

test.describe("membuka link tanpa akun", () => {
  test("password salah ditolak; password benar menampilkan isi hanya-baca dan sisa hari", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Notulen rapat");
    await page.goto(`/p/${ids["Notulen rapat"]}`);
    await expectSaved(page);
    await editor(page).click();
    await page.keyboard.type("Keputusan: peluncuran tanggal 1 Desember.");
    await expectSaved(page);
    const link = await shareViaApi(page, ids["Notulen rapat"] as string);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await expect(
        visitor.page.getByRole("heading", { name: "Halaman ini dilindungi password" }),
      ).toBeVisible();
      // Judul halaman tidak terlihat sebelum password benar.
      await expect(visitor.page.locator("body")).not.toContainText("Notulen rapat");
      // Halaman link view tidak boleh diindeks dan tidak membawa Referer.
      await expect(visitor.page.locator('meta[name="robots"]')).toHaveAttribute(
        "content",
        "noindex, nofollow",
      );
      await expect(visitor.page.locator('meta[name="referrer"]')).toHaveAttribute(
        "content",
        "no-referrer",
      );

      await unlock(visitor.page, "tebakan-salah");
      await expect(visitor.page.getByRole("alert")).toHaveText("Password salah. Coba lagi.");

      await unlock(visitor.page);
      await expect(visitor.page.getByRole("heading", { name: "Notulen rapat" })).toBeVisible();
      await expect(editor(visitor.page)).toContainText("Keputusan: peluncuran tanggal 1 Desember.");
      await expect(visitor.page.getByText("Hanya baca")).toBeVisible();
      await expect(visitor.page.locator("[data-share-remaining]")).toHaveText(
        "Akses di perangkat ini berakhir dalam 7 hari",
      );
      // Tanpa kerangka aplikasi, dan isinya tidak bisa diubah.
      await expect(visitor.page.getByRole("complementary", { name: "Navigasi" })).toHaveCount(0);
      await expect(editor(visitor.page)).toHaveAttribute("contenteditable", "false");

      // Dibuka lagi (perangkat yang sama): tidak perlu password lagi.
      await visitor.page.reload();
      await expect(editor(visitor.page)).toContainText("Keputusan");
      expect(await purpleTextElements(visitor.page)).toEqual([]);
    } finally {
      await visitor.context.close();
    }
  });

  test("perubahan dari anggota muncul live, dan tamu tidak tampil sebagai kolaborator", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Live");
    const link = await shareViaApi(page, ids.Live as string);
    await page.goto(`/p/${ids.Live}`);
    await expectSaved(page);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await unlock(visitor.page);
      await expect(visitor.page.getByRole("heading", { name: "Live" })).toBeVisible();
      await expect(visitor.page.locator("[data-share-viewer] .bn-editor")).toBeVisible();

      await editor(page).click();
      await page.keyboard.type("Diketik saat tamu membuka.");
      await expect(editor(visitor.page)).toContainText("Diketik saat tamu membuka.");

      // Anggota tidak melihat tamu di daftar kolaborator, dan tamu tidak melihat cursor anggota.
      await expect(page.getByRole("list", { name: "Sedang membuka halaman ini" })).toHaveCount(0);
      await expect(visitor.page.locator(".bn-collaboration-cursor__base")).toHaveCount(0);
    } finally {
      await visitor.context.close();
    }
  });

  test("gambar di halaman tampil lewat link", async ({ page, browser }) => {
    const ids = await createPages(page, "Galeri");
    await page.goto(`/p/${ids.Galeri}`);
    await expectSaved(page);
    await editor(page).click();
    await page.keyboard.type("/gambar");
    await page.keyboard.press("Enter");
    await page
      .locator('.bn-panel input[type="file"], [data-slot="popover-content"] input[type="file"]')
      .first()
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });
    await expect(editor(page).locator("img")).toHaveAttribute("src", /\/api\/files\//);
    await expectSaved(page);
    const link = await shareViaApi(page, ids.Galeri as string);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await unlock(visitor.page);
      const image = editor(visitor.page).locator("img");
      await expect(image).toHaveAttribute(
        "src",
        new RegExp(`^${E2E_API_URL}/api/share/[A-Za-z0-9_-]+/files/[0-9a-f-]{36}$`),
      );
      await expect
        .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
        .toBe(true);
    } finally {
      await visitor.context.close();
    }
  });

  test("link induk tidak membuka sub-halamannya", async ({ page, browser }) => {
    const ids = await createPages(
      page,
      `
      Proyek
        Rahasia anak
    `,
    );
    const link = await shareViaApi(page, ids.Proyek as string);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await unlock(visitor.page);
      await expect(visitor.page.getByRole("heading", { name: "Proyek" })).toBeVisible();
      await expect(visitor.page.locator("body")).not.toContainText("Rahasia anak");
      // Alamat halaman aplikasi tetap butuh login.
      await visitor.page.goto(`/p/${ids["Rahasia anak"]}`);
      await expect(visitor.page).toHaveURL(/\/login/);
    } finally {
      await visitor.context.close();
    }
  });
});

test.describe("memutus akses", () => {
  test("mencabut link dari dialog langsung menutup halaman di browser tamu, tanpa reload", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Dicabut");
    const link = await shareViaApi(page, ids.Dicabut as string);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await unlock(visitor.page);
      await expect(visitor.page.getByRole("heading", { name: "Dicabut" })).toBeVisible();

      await page.goto(`/p/${ids.Dicabut}`);
      await shareButton(page).click();
      await shareDialog(page).getByRole("button", { name: "Cabut link" }).click();
      await page
        .getByRole("alertdialog", { name: "Cabut link?" })
        .getByRole("button", { name: "Cabut link" })
        .click();
      await expect(shareDialog(page).getByRole("button", { name: "Buat link" })).toBeVisible();

      await expect(visitor.page.getByRole("heading", { name: "Link tidak tersedia" })).toBeVisible({
        timeout: 15_000,
      });
      await expect(visitor.page.locator("body")).not.toContainText("Dicabut");
    } finally {
      await visitor.context.close();
    }
  });

  test("mengganti password mengembalikan tamu ke form password, tanpa reload", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Ganti password");
    const link = await shareViaApi(page, ids["Ganti password"] as string);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(link);
      await unlock(visitor.page);
      await expect(visitor.page.getByRole("heading", { name: "Ganti password" })).toBeVisible();

      await page.goto(`/p/${ids["Ganti password"]}`);
      await shareButton(page).click();
      await shareDialog(page).getByLabel("Password baru").fill("password-baru-2026");
      await shareDialog(page).getByRole("button", { name: "Ganti password" }).click();
      await expect(page.locator("[data-sonner-toast]")).toContainText("Password diganti");

      await expect(
        visitor.page.getByRole("heading", { name: "Halaman ini dilindungi password" }),
      ).toBeVisible({ timeout: 15_000 });
      await unlock(visitor.page, PASSWORD);
      await expect(visitor.page.getByRole("alert")).toHaveText("Password salah. Coba lagi.");
      await unlock(visitor.page, "password-baru-2026");
      await expect(visitor.page.getByRole("heading", { name: "Ganti password" })).toBeVisible();
    } finally {
      await visitor.context.close();
    }
  });

  test("buat ulang link: alamat lama tidak berfungsi lagi", async ({ page, browser }) => {
    const ids = await createPages(page, "Buat ulang");
    const oldLink = await shareViaApi(page, ids["Buat ulang"] as string);
    await page.goto(`/p/${ids["Buat ulang"]}`);
    await shareButton(page).click();
    const before = await shareDialog(page).locator("[data-share-url]").inputValue();
    await shareDialog(page).getByRole("button", { name: "Buat ulang link" }).click();
    await page
      .getByRole("alertdialog", { name: "Buat ulang link?" })
      .getByRole("button", { name: "Buat ulang link" })
      .click();
    await expect(shareDialog(page).locator("[data-share-url]")).not.toHaveValue(before);

    const visitor = await guest(browser);
    try {
      await visitor.page.goto(oldLink);
      await expect(
        visitor.page.getByRole("heading", { name: "Link tidak tersedia" }),
      ).toBeVisible();
    } finally {
      await visitor.context.close();
    }
  });
});

test("tampilan link view tidak bergulir ke samping di layar ponsel", async ({ page, browser }) => {
  const ids = await createPages(page, "Ponsel");
  const link = await shareViaApi(page, ids.Ponsel as string);
  const visitor = await guest(browser);
  try {
    await visitor.page.setViewportSize({ width: 360, height: 740 });
    await visitor.page.goto(link);
    await unlock(visitor.page);
    await expect(visitor.page.getByRole("heading", { name: "Ponsel" })).toBeVisible();
    // Di layar sempit sisa hari pindah dari header ke atas judul.
    await expect(
      visitor.page
        .getByText("Akses di perangkat ini berakhir dalam 7 hari")
        .filter({ visible: true }),
    ).toHaveCount(1);
    const overflow = await visitor.page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  } finally {
    await visitor.context.close();
  }
});

test.describe("aksesibilitas link view", () => {
  async function violations(page: Page, include?: string): Promise<string[]> {
    await page.evaluate(() =>
      Promise.race([
        Promise.all(
          document
            .getAnimations()
            .filter((animation) => animation.effect?.getComputedTiming().iterations !== Infinity)
            .map((animation) => animation.finished.catch(() => {})),
        ),
        new Promise((resolve) => setTimeout(resolve, 1000)),
      ]),
    );
    let builder = new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]);
    if (include) builder = builder.include(include);
    const results = await builder.analyze();
    return results.violations.map(
      (violation) =>
        `${violation.id}: ${violation.nodes
          .slice(0, 3)
          .map(
            (node) =>
              `${node.target.join(" ")} :: ${node.any
                .map((c) => c.message)
                .join("; ")
                .slice(0, 140)}`,
          )
          .join(" | ")}`,
    );
  }

  for (const theme of ["light", "dark"] as const) {
    test(`form password, isi halaman, dan dialog Bagikan (tema ${theme === "light" ? "terang" : "gelap"})`, async ({
      page,
      browser,
    }) => {
      test.setTimeout(90_000);
      await page.addInitScript(
        (value) => localStorage.setItem("infinite-notion:theme", value),
        theme,
      );
      const ids = await createPages(page, "Aksesibel");
      await page.goto(`/p/${ids.Aksesibel}`);
      await expectSaved(page);
      await editor(page).click();
      await page.keyboard.type("Isi untuk diperiksa.");
      await expectSaved(page);

      await shareButton(page).click();
      await expect(shareDialog(page).getByRole("button", { name: "Buat link" })).toBeVisible();
      expect(await violations(page, '[role="dialog"]'), "dialog tanpa link").toEqual([]);
      await shareDialog(page).getByLabel("Password link").fill(PASSWORD);
      await shareDialog(page).getByRole("button", { name: "Buat link" }).click();
      const url = await shareDialog(page).locator("[data-share-url]").inputValue();
      expect(await violations(page, '[role="dialog"]'), "dialog dengan link").toEqual([]);

      const visitor = await guest(browser);
      try {
        await visitor.page.addInitScript(
          (value) => localStorage.setItem("infinite-notion:theme", value),
          theme,
        );
        await visitor.page.goto(new URL(url).pathname);
        await expect(visitor.page.getByPlaceholder("Password link")).toBeFocused();
        await unlock(visitor.page, "tebakan-salah");
        await expect(visitor.page.getByRole("alert")).toBeVisible();
        expect(await violations(visitor.page), "form password").toEqual([]);

        await unlock(visitor.page);
        await expect(editor(visitor.page)).toContainText("Isi untuk diperiksa.");
        expect(await violations(visitor.page), "isi halaman").toEqual([]);
        expect(await purpleTextElements(visitor.page)).toEqual([]);
      } finally {
        await visitor.context.close();
      }
    });
  }
});
