import AxeBuilder from "@axe-core/playwright";
import { E2E_API_URL, E2E_MAX_UPLOAD_MB, E2E_WEB_URL } from "../playwright.config";
import { expect, type Page, test } from "./fixtures";
import { apiPages, createPages, loginAs, purpleTextElements, resetPages } from "./helpers";

// Fase 4A: pencarian, berkas, ikon dan cover, duplikat, shortcut, dan aksesibilitas.
// Berbagi workspace dengan pages.spec.ts dan editor.spec.ts, jadi test di file ini berjalan
// bergantian dan proyeknya menunggu proyek "editor" selesai.
test.describe.configure({ mode: "default" });

const editor = (page: Page) => page.locator(".bn-editor");
const titleBox = (page: Page) => page.getByRole("textbox", { name: "Judul halaman" });
const syncStatus = (page: Page) => page.locator("[data-sync-status]");
const sidebar = (page: Page) => page.getByRole("complementary", { name: "Navigasi" });
const treeRow = (page: Page, id: string) =>
  page.locator(`[data-page-row="${id}"][data-section="tree"]`);
const searchDialog = (page: Page) => page.getByRole("dialog", { name: "Cari halaman" });
const searchInput = (page: Page) => page.getByPlaceholder("Cari judul atau isi halaman…");
const toast = (page: Page) => page.locator("[data-sonner-toast]");

/** PNG 1x1 piksel yang valid. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script></svg>';

async function expectSaved(page: Page) {
  await expect(syncStatus(page)).toHaveAttribute("data-sync-status", "saved");
}

async function typeInEditor(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.type(text);
}

/** Menunggu sampai server menemukan `query` (isi dokumen disimpan beberapa detik setelah diketik). */
async function expectSearchable(page: Page, query: string) {
  await expect
    .poll(
      async () => {
        const response = await page.request.get(
          `${E2E_API_URL}/api/search?q=${encodeURIComponent(query)}`,
        );
        return ((await response.json()) as { results: unknown[] }).results.length;
      },
      { timeout: 15_000 },
    )
    .toBeGreaterThan(0);
}

/** Gambar di dalam editor atau cover yang benar-benar termuat (bukan ikon gambar rusak). */
async function expectImageLoaded(page: Page, selector: string) {
  await expect
    .poll(() =>
      page.evaluate((sel) => {
        const image = document.querySelector<HTMLImageElement>(sel);
        return Boolean(image?.complete && image.naturalWidth > 0);
      }, selector),
    )
    .toBe(true);
}

let browserErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(`console: ${message.text()}`);
  });
  await loginAs(page, "Citra Dewi");
  await resetPages(page);
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const state = await page
    .evaluate(() => ({
      url: location.pathname,
      dialogs: Array.from(document.querySelectorAll('[role="dialog"]')).map(
        (el) => el.getAttribute("aria-label") ?? el.textContent?.slice(0, 60),
      ),
      toasts: Array.from(document.querySelectorAll("[data-sonner-toast]")).map((el) =>
        el.textContent?.slice(0, 120),
      ),
      main: document.querySelector("main")?.textContent?.slice(0, 200),
    }))
    .catch(() => null);
  console.log(`[diagnosa] ${testInfo.title}\n  keadaan: ${JSON.stringify(state)}`);
  for (const error of browserErrors.slice(0, 10)) console.log(`  ${error.slice(0, 300)}`);
});

test.describe("pencarian", () => {
  test("Ctrl+K menemukan halaman dari judul seketika dan membukanya dengan Enter", async ({
    page,
  }) => {
    const ids = await createPages(
      page,
      `
      Rapat mingguan
      Proyek
        Notulen rapat
      Anggaran 2026
    `,
    );
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Selamat datang/ })).toBeVisible();

    await page.keyboard.press("Control+k");
    await expect(searchDialog(page)).toBeVisible();
    await expect(searchInput(page)).toBeFocused();

    await page.keyboard.type("rapat");
    const options = searchDialog(page).getByRole("option");
    await expect(options).toHaveText([/^Rapat mingguan/, /^Notulen rapat/]);
    // Hasil di dalam halaman lain menyebut induknya.
    await expect(options.nth(1)).toContainText("Proyek");

    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(new RegExp(`/p/${ids["Notulen rapat"]}$`));
    await expect(searchDialog(page)).toBeHidden();
    await expect(titleBox(page)).toHaveValue("Notulen rapat");
  });

  test("menemukan halaman dari isinya, dengan cuplikan yang menandai kata yang cocok", async ({
    page,
  }) => {
    const ids = await createPages(page, "Catatan harian\nLainnya");
    await page.goto(`/p/${ids["Catatan harian"]}`);
    await expectSaved(page);
    await typeInEditor(page, "Pembahasan flamboyan berjalan lancar hari ini.");
    await expectSaved(page);
    await expectSearchable(page, "flamboyan");

    await page.keyboard.press("Escape");
    await sidebar(page).getByRole("button", { name: "Cari" }).click();
    await expect(searchInput(page)).toBeFocused();
    await page.keyboard.type("flamb");

    const option = searchDialog(page).getByRole("option");
    await expect(option).toHaveCount(1);
    await expect(option).toContainText("Catatan harian");
    await expect(option.locator("mark")).toHaveText("flamboyan");
    // Penanda kecocokan memakai latar ungu lembut; teksnya tetap berwarna teks biasa.
    expect(await purpleTextElements(page)).toEqual([]);
  });

  test("kotak kosong menampilkan halaman yang terakhir dibuka; tanpa hasil ada pesannya", async ({
    page,
  }) => {
    const ids = await createPages(page, "Pertama\nKedua\nKetiga");
    await page.goto(`/p/${ids.Kedua}`);
    await expect(titleBox(page)).toHaveValue("Kedua");
    await page.goto(`/p/${ids.Ketiga}`);
    await expect(titleBox(page)).toHaveValue("Ketiga");

    await page.keyboard.press("Control+k");
    const dialog = searchDialog(page);
    await expect(dialog.getByText("Terakhir dibuka")).toBeVisible();
    await expect(dialog.getByRole("option").first()).toContainText("Ketiga");
    await expect(dialog.getByRole("option").nth(1)).toContainText("Kedua");
    await expect(dialog.getByRole("option", { name: "Halaman baru" })).toBeVisible();

    await page.keyboard.type("zzzqqq");
    await expect(dialog.getByText('Tidak ada halaman yang cocok dengan "zzzqqq".')).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });

  test("di editor, Ctrl+K membuat tautan saat ada teks terpilih dan mencari saat tidak ada", async ({
    page,
  }) => {
    const ids = await createPages(page, "Tautan");
    await page.goto(`/p/${ids.Tautan}`);
    await expectSaved(page);
    await typeInEditor(page, "kata");

    // Tanpa teks terpilih: pencarian.
    await page.keyboard.press("Control+k");
    await expect(searchDialog(page)).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(searchDialog(page)).toBeHidden();

    // Dengan teks terpilih: shortcut milik editor (tautan), pencarian tidak terbuka.
    await editor(page).getByText("kata").dblclick();
    // Pintasan tautan milik toolbar format BlockNote, yang muncul sesaat setelah teks dipilih.
    await expect(page.getByRole("button", { name: "Buat tautan" })).toBeVisible();
    await page.keyboard.press("Control+k");
    await expect(page.getByPlaceholder("Ubah URL")).toBeVisible();
    await expect(searchDialog(page)).toBeHidden();
  });
});

test.describe("shortcut", () => {
  test("Ctrl+Alt+N membuat halaman baru dan Ctrl+/ menampilkan daftar shortcut", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Selamat datang/ })).toBeVisible();

    await page.keyboard.press("Control+Alt+n");
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
    await expect(titleBox(page)).toBeFocused();
    await expect.poll(async () => (await apiPages(page)).length).toBe(1);

    await page.keyboard.press("Control+/");
    const dialog = page.getByRole("dialog", { name: "Pintasan keyboard" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Cari halaman");
    await expect(dialog).toContainText("Pindahkan halaman atau favorit ke atas atau ke bawah");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();

    // Juga bisa dibuka dari menu akun.
    await page.getByRole("button", { name: "Menu akun" }).click();
    await page.getByRole("menuitem", { name: /Pintasan keyboard/ }).click();
    await expect(dialog).toBeVisible();
  });
});

test.describe("berkas", () => {
  test("gambar yang diunggah lewat editor tampil, tersimpan, dan tidak bisa dibuka tanpa login", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Galeri");
    await page.goto(`/p/${ids.Galeri}`);
    await expectSaved(page);

    await typeInEditor(page, "/gambar");
    await page.keyboard.press("Enter");
    await page
      .locator('.bn-panel input[type="file"], [data-slot="popover-content"] input[type="file"]')
      .first()
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: PNG });

    const image = editor(page).locator("img");
    await expect(image).toBeVisible();
    // Yang disimpan di dokumen adalah alamat relatif; saat ditampilkan diberi host API.
    const src = (await image.getAttribute("src")) ?? "";
    expect(src).toMatch(new RegExp(`^${E2E_API_URL}/api/files/[0-9a-f-]{36}$`));
    await expectImageLoaded(page, ".bn-editor img");
    await expectSaved(page);

    await page.reload();
    await expect(editor(page).locator("img")).toHaveAttribute("src", src);
    await expectImageLoaded(page, ".bn-editor img");

    // Tanpa sesi, alamat yang sama ditolak.
    const anonymous = await browser.newContext();
    try {
      const response = await anonymous.request.get(src);
      expect(response.status()).toBe(401);
    } finally {
      await anonymous.close();
    }
  });

  test("gambar yang ditempel ke editor ikut diunggah", async ({ page }) => {
    const ids = await createPages(page, "Tempel");
    await page.goto(`/p/${ids.Tempel}`);
    await expectSaved(page);
    await editor(page).click();

    await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], "tempel.png", { type: "image/png" }));
      document
        .querySelector(".bn-editor")
        ?.dispatchEvent(
          new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
        );
    }, PNG.toString("base64"));

    await expect(editor(page).locator("img")).toHaveAttribute(
      "src",
      new RegExp(`^${E2E_API_URL}/api/files/`),
    );
    await expectImageLoaded(page, ".bn-editor img");
  });

  test("gambar yang dijatuhkan ke editor ikut diunggah", async ({ page }) => {
    const ids = await createPages(page, "Jatuhkan");
    await page.goto(`/p/${ids.Jatuhkan}`);
    await expectSaved(page);
    await typeInEditor(page, "Paragraf sebelum gambar.");

    await page.evaluate((base64) => {
      const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
      const data = new DataTransfer();
      data.items.add(new File([bytes], "jatuh.png", { type: "image/png" }));
      const target = document.querySelector(".bn-editor") as HTMLElement;
      const box = target.getBoundingClientRect();
      const init = {
        dataTransfer: data,
        bubbles: true,
        cancelable: true,
        clientX: box.left + 40,
        clientY: box.top + 10,
      };
      target.dispatchEvent(new DragEvent("dragenter", init));
      target.dispatchEvent(new DragEvent("dragover", init));
      target.dispatchEvent(new DragEvent("drop", init));
    }, PNG.toString("base64"));

    await expect(editor(page).locator("img")).toHaveAttribute(
      "src",
      new RegExp(`^${E2E_API_URL}/api/files/`),
    );
    await expectImageLoaded(page, ".bn-editor img");
    await expect(editor(page)).toContainText("Paragraf sebelum gambar.");
  });

  test("SVG yang diunggah diunduh, bukan dirender; berkas terlalu besar ditolak dengan pesan jelas", async ({
    page,
  }) => {
    const ids = await createPages(page, "Lampiran");
    await page.goto(`/p/${ids.Lampiran}`);
    await expectSaved(page);

    await typeInEditor(page, "/berkas");
    await page.keyboard.press("Enter");
    const input = page
      .locator('.bn-panel input[type="file"], [data-slot="popover-content"] input[type="file"]')
      .first();

    // Lebih besar dari batas server e2e: ditolak sebelum dikirim.
    const uploads: string[] = [];
    page.on("request", (request) => {
      if (request.method() === "POST" && request.url().includes("/api/files")) {
        uploads.push(request.url());
      }
    });
    await input.setInputFiles({
      name: "besar.bin",
      mimeType: "application/octet-stream",
      buffer: Buffer.alloc(E2E_MAX_UPLOAD_MB * 1024 * 1024 + 1, 1),
    });
    await expect(toast(page)).toContainText(
      `Berkas terlalu besar. Ukuran paling besar ${E2E_MAX_UPLOAD_MB} MB.`,
    );
    expect(uploads).toEqual([]);

    const uploaded = page.waitForResponse(
      (response) => response.request().method() === "POST" && response.url().includes("/api/files"),
    );
    await input.setInputFiles({
      name: "gambar.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from(SVG),
    });
    const file = (await (await uploaded).json()) as { url: string; mime: string };
    expect(file.mime).not.toMatch(/svg|html/);

    const response = await page.request.get(`${E2E_API_URL}${file.url}`);
    expect(response.headers()["content-disposition"]).toMatch(/^attachment; /);
    expect(response.headers()["content-type"]).not.toMatch(/svg|html/);
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    // Tidak ada gambar yang dirender dari berkas itu.
    await expect(editor(page).locator("img")).toHaveCount(0);
  });
});

test.describe("ikon dan cover", () => {
  test("ikon dipilih dari pemilih emoji, tampil di sidebar, dan bisa dihapus", async ({ page }) => {
    const ids = await createPages(page, "Peluncuran");
    await page.goto(`/p/${ids.Peluncuran}`);
    await expect(titleBox(page)).toHaveValue("Peluncuran");

    await titleBox(page).hover();
    await page.getByRole("button", { name: "Tambah ikon" }).click();
    const search = page.getByRole("textbox", { name: "Cari emoji" });
    await expect(search).toBeFocused();
    await search.fill("rocket");
    await expect(page.getByRole("button", { name: "rocket", exact: true })).toBeVisible();
    await page.keyboard.press("Enter");

    const iconButton = page.getByRole("button", { name: "Ganti ikon: 🚀" });
    await expect(iconButton).toBeVisible();
    await expect(treeRow(page, ids.Peluncuran as string)).toContainText("🚀");
    await expect
      .poll(async () => (await apiPagesWithIcon(page))[ids.Peluncuran as string])
      .toBe("🚀");

    await page.reload();
    await expect(iconButton).toBeVisible();

    // Lewat keyboard: buka pemilih, pindah dari kotak cari ke emoji pertama, pilih.
    await iconButton.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("textbox", { name: "Cari emoji" })).toBeFocused();
    await expect(page.getByRole("button", { name: "grinning face", exact: true })).toBeVisible();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("button", { name: "grinning face", exact: true })).toBeFocused();
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: /^Ganti ikon: (?!🚀)/u })).toBeVisible();

    await page.getByRole("button", { name: /^Ganti ikon:/ }).click();
    await page.getByRole("button", { name: "Hapus ikon" }).click();
    await expect(page.getByRole("button", { name: /^Ganti ikon:/ })).toHaveCount(0);
    await expect
      .poll(async () => (await apiPagesWithIcon(page))[ids.Peluncuran as string])
      .toBeNull();
  });

  test("cover diunggah dari perangkat, tampil di atas halaman, dan bisa dihapus", async ({
    page,
  }) => {
    const ids = await createPages(page, "Sampul");
    await page.goto(`/p/${ids.Sampul}`);
    await expect(titleBox(page)).toHaveValue("Sampul");
    await expect(page.locator("[data-page-cover]")).toHaveCount(0);

    await titleBox(page).hover();
    await expect(page.getByRole("button", { name: "Tambah cover" })).toBeVisible();
    const fileInput = page.getByLabel("Pilih gambar cover").first();

    // Berkas yang bukan gambar ditolak (tipe ditentukan server dari isinya).
    await fileInput.setInputFiles({
      name: "bukan-gambar.png",
      mimeType: "image/png",
      buffer: Buffer.from("ini teks biasa"),
    });
    await expect(toast(page).filter({ hasText: "Cover harus berupa gambar" })).toBeVisible();
    await expect(page.locator("[data-page-cover]")).toHaveCount(0);

    await fileInput.setInputFiles({ name: "sampul.png", mimeType: "image/png", buffer: PNG });
    const cover = page.locator("[data-page-cover]");
    await expect(cover).toHaveAttribute("src", new RegExp(`^${E2E_API_URL}/api/files/`));
    await expectImageLoaded(page, "[data-page-cover]");

    await page.reload();
    await expectImageLoaded(page, "[data-page-cover]");

    await cover.hover();
    await page.getByRole("button", { name: "Hapus cover" }).click();
    await expect(page.locator("[data-page-cover]")).toHaveCount(0);
    await page.reload();
    await expect(titleBox(page)).toHaveValue("Sampul");
    await expect(page.locator("[data-page-cover]")).toHaveCount(0);
  });

  test("cover dari tautan https tampil; tautan bukan https atau yang gagal dimuat ditolak", async ({
    page,
  }) => {
    // "Situs luar" tiruan: tidak ada jaringan sungguhan di test.
    const external = "https://gambar.contoh.test";
    await page.route(`${external}/**`, (route) =>
      route.request().url().endsWith("/ok.png")
        ? route.fulfill({ status: 200, contentType: "image/png", body: PNG })
        : route.fulfill({ status: 404, contentType: "text/plain", body: "tidak ada" }),
    );
    const ids = await createPages(page, "Sampul tautan");
    await page.goto(`/p/${ids["Sampul tautan"]}`);
    await expect(titleBox(page)).toHaveValue("Sampul tautan");

    await titleBox(page).hover();
    await page.getByRole("button", { name: "Tambah cover" }).click();
    const link = page.getByLabel("Atau pakai tautan gambar");
    const use = page.getByRole("button", { name: "Pakai" });

    await link.fill(`http://gambar.contoh.test/ok.png`);
    await use.click();
    await expect(page.getByRole("alert")).toHaveText("Hanya tautan https yang bisa dipakai.");
    await expect(link).toHaveAttribute("aria-invalid", "true");

    await link.fill(`${external}/rusak.png`);
    await use.click();
    await expect(page.getByRole("alert")).toContainText("Gambar tidak bisa dimuat");
    await expect(page.locator("[data-page-cover]")).toHaveCount(0);

    await link.fill(`${external}/ok.png`);
    await use.click();
    const cover = page.locator("[data-page-cover]");
    await expect(cover).toHaveAttribute("src", `${external}/ok.png`);
    await expect(cover).toHaveAttribute("referrerpolicy", "no-referrer");
    await expectImageLoaded(page, "[data-page-cover]");
    await expect
      .poll(async () => {
        const response = await page.request.get(`${E2E_API_URL}/api/pages`);
        const pages = (await response.json()) as { pages: { id: string; coverUrl: string }[] };
        return pages.pages.find((each) => each.id === ids["Sampul tautan"])?.coverUrl;
      })
      .toBe(`${external}/ok.png`);
  });
});

/** Ikon tiap halaman menurut server. */
async function apiPagesWithIcon(page: Page): Promise<Record<string, string | null>> {
  const response = await page.request.get(`${E2E_API_URL}/api/pages`);
  const { pages } = (await response.json()) as { pages: { id: string; icon: string | null }[] };
  return Object.fromEntries(pages.map((item) => [item.id, item.icon]));
}

test.describe("duplikat", () => {
  test("menduplikat halaman beserta isi dan halaman di dalamnya", async ({ page }) => {
    const ids = await createPages(
      page,
      `
      Proyek
        Rencana
      Lain
    `,
    );
    await page.goto(`/p/${ids.Proyek}`);
    await expectSaved(page);
    await typeInEditor(page, "Isi proyek yang harus ikut tersalin.");
    await expectSaved(page);
    // Duplikat menyalin isi yang sudah disimpan server.
    await expectSearchable(page, "tersalin");

    const row = treeRow(page, ids.Proyek as string);
    await row.hover();
    await row.getByRole("button", { name: "Aksi lainnya" }).click();
    await page.getByRole("menuitem", { name: "Duplikat" }).click();

    // Baris duplikat langsung muncul, tepat di bawah halaman asal.
    const copyLink = sidebar(page).getByRole("link", { name: "Proyek (salinan)" });
    await expect(copyLink).toBeVisible();
    await expect
      .poll(async () => (await apiPages(page)).map((item) => item.title).sort())
      .toEqual(["Lain", "Proyek", "Proyek (salinan)", "Rencana", "Rencana"]);

    const rootTitles = await sidebar(page)
      .locator('[data-section="tree"] a')
      .evaluateAll((links) => links.map((link) => link.textContent?.trim()));
    expect(rootTitles.indexOf("Proyek (salinan)")).toBeGreaterThan(rootTitles.indexOf("Proyek"));
    expect(rootTitles.indexOf("Proyek (salinan)")).toBeLessThan(rootTitles.indexOf("Lain"));

    await copyLink.click();
    await expect(titleBox(page)).toHaveValue("Proyek (salinan)");
    await expect(editor(page)).toContainText("Isi proyek yang harus ikut tersalin.");

    // Halaman di dalamnya ikut: duplikat punya anak "Rencana" sendiri.
    const pages = await apiPages(page);
    const copy = pages.find((item) => item.title === "Proyek (salinan)");
    const children = pages.filter((item) => item.parentId === copy?.id);
    expect(children.map((item) => item.title)).toEqual(["Rencana"]);
    expect(children[0]?.id).not.toBe(ids.Rencana);
  });
});

test.describe("keyboard di sidebar", () => {
  test("tombol panah berpindah antar-halaman, Alt+panah memindahkan halaman", async ({ page }) => {
    const ids = await createPages(page, "Satu\nDua\nTiga");
    await page.goto("/");
    const link = (title: string) => sidebar(page).getByRole("link", { name: title, exact: true });
    await expect(link("Satu")).toBeVisible();

    await link("Satu").focus();
    await page.keyboard.press("ArrowDown");
    await expect(link("Dua")).toBeFocused();
    await page.keyboard.press("ArrowDown");
    await expect(link("Tiga")).toBeFocused();
    await page.keyboard.press("ArrowUp");
    await expect(link("Dua")).toBeFocused();

    const order = async () => {
      const pages = await apiPages(page);
      const roots = pages.filter((item) => item.parentId === null);
      roots.sort((a, b) => (a.position < b.position ? -1 : 1));
      return roots.map((item) => item.title);
    };

    // Alt+bawah: "Dua" bertukar dengan "Tiga"; fokus tetap di "Dua".
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(order).toEqual(["Satu", "Tiga", "Dua"]);
    await expect(link("Dua")).toBeFocused();

    await page.keyboard.press("Alt+ArrowUp");
    await expect.poll(order).toEqual(["Satu", "Dua", "Tiga"]);

    // Alt+kanan: "Dua" masuk ke "Satu"; Alt+kiri: keluar lagi, tepat di bawah "Satu".
    await page.keyboard.press("Alt+ArrowRight");
    await expect
      .poll(async () => (await apiPages(page)).find((item) => item.id === ids.Dua)?.parentId)
      .toBe(ids.Satu);
    await expect(link("Dua")).toBeFocused();
    await page.keyboard.press("Alt+ArrowLeft");
    await expect.poll(order).toEqual(["Satu", "Dua", "Tiga"]);

    // Pemindahan diumumkan untuk pembaca layar.
    await expect(sidebar(page).locator('[aria-live="polite"]')).toHaveText('"Dua" dipindahkan');
  });
});

test.describe("halaman tidak ditemukan", () => {
  test("alamat halaman yang salah tetap menampilkan kerangka aplikasi", async ({ page }) => {
    await page.goto("/p/019a0000-0000-7000-8000-00000000dead");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(sidebar(page)).toBeVisible();
    await page.getByRole("link", { name: "Kembali ke beranda" }).click();
    await expect(page).toHaveURL(`${E2E_WEB_URL}/`);
  });

  test("alamat yang tidak dikenal menampilkan halaman 404 dengan jalan pulang", async ({
    page,
  }) => {
    await page.goto("/alamat/yang/tidak/ada");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(page.getByRole("main")).toHaveCount(1);
    await page.getByRole("link", { name: "Kembali ke beranda" }).click();
    await expect(page.getByRole("heading", { name: /Selamat datang/ })).toBeVisible();
  });
});

test.describe("aksesibilitas", () => {
  /** Pelanggaran aksesibilitas yang ditemukan axe, diringkas supaya pesan gagalnya terbaca. */
  async function violations(page: Page, include?: string): Promise<string[]> {
    // Dialog dan tombol muncul dengan animasi singkat; di tengah animasi warnanya masih
    // setengah transparan dan kontrasnya terbaca salah. Periksa setelah semuanya diam.
    // Animasi yang berulang terus (misalnya ikon memuat) dilewati, dan penantiannya dibatasi.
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
        `${violation.id} (${violation.impact}): ${violation.nodes
          .slice(0, 3)
          .map(
            (node) =>
              `${node.target.join(" ").slice(0, 60)} ${node.html.slice(0, 90)} :: ${node.any
                .map((check) => check.message)
                .join("; ")
                .slice(0, 160)}`,
          )
          .join(" | ")}`,
    );
  }

  for (const theme of ["light", "dark"] as const) {
    // Memeriksa lima tampilan dengan axe; di mesin yang sibuk bisa lebih dari 30 detik.
    test(`tidak ada pelanggaran WCAG yang terdeteksi otomatis (tema ${theme === "light" ? "terang" : "gelap"})`, async ({
      page,
    }) => {
      test.setTimeout(90_000);
      await page.addInitScript((value) => {
        localStorage.setItem("infinite-notion:theme", value);
      }, theme);
      const ids = await createPages(
        page,
        `
        Proyek
          Notulen
        Arsip
      `,
      );

      await page.goto("/");
      await expect(page.getByRole("heading", { name: /Selamat datang/ })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
        theme === "dark",
      );
      expect(await violations(page), "beranda").toEqual([]);

      await page.goto(`/p/${ids.Notulen}`);
      await expectSaved(page);
      await typeInEditor(page, "Isi halaman untuk diperiksa.");
      // Tombol tambah ikon dan cover muncul perlahan saat kepala halaman di-hover; kontrasnya
      // diperiksa setelah tampil penuh.
      await titleBox(page).hover();
      await expect(page.getByRole("button", { name: "Tambah ikon" }).locator("..")).toHaveCSS(
        "opacity",
        "1",
      );
      expect(await violations(page), "halaman dengan editor").toEqual([]);

      await page.keyboard.press("Control+k");
      await expect(searchDialog(page)).toBeVisible();
      await page.keyboard.type("no");
      await expect(searchDialog(page).getByRole("option")).toHaveCount(1);
      expect(await violations(page, '[role="dialog"]'), "palet pencarian").toEqual([]);
      await page.keyboard.press("Escape");

      await page.keyboard.press("Control+/");
      await expect(page.getByRole("dialog", { name: "Pintasan keyboard" })).toBeVisible();
      expect(await violations(page, '[role="dialog"]'), "dialog pintasan").toEqual([]);
      await page.keyboard.press("Escape");

      await titleBox(page).hover();
      await page.getByRole("button", { name: "Tambah ikon" }).click();
      await expect(page.getByRole("button", { name: "rocket", exact: true })).toBeAttached();
      expect(await violations(page, '[data-slot="popover-content"]'), "pemilih ikon").toEqual([]);
      expect(await purpleTextElements(page)).toEqual([]);
      await page.keyboard.press("Escape");

      // Pemilih cover (4D.4), termasuk keadaan error tautan.
      await titleBox(page).hover();
      await page.getByRole("button", { name: "Tambah cover" }).click();
      await page.getByLabel("Atau pakai tautan gambar").fill("http://contoh.id/a.png");
      await page.getByRole("button", { name: "Pakai" }).click();
      await expect(page.getByRole("alert")).toBeVisible();
      expect(await violations(page, '[data-slot="popover-content"]'), "pemilih cover").toEqual([]);
      expect(await purpleTextElements(page)).toEqual([]);
    });
  }

  test("dialog menjebak fokus dan mengembalikannya ke pemicu saat ditutup", async ({ page }) => {
    await createPages(page, "Satu");
    await page.goto("/");
    const trigger = sidebar(page).getByRole("button", { name: "Cari" });
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(searchInput(page)).toBeFocused();

    // Palet hanya punya satu kontrol: Tab tidak memindahkan fokus ke mana pun.
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(searchInput(page)).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(searchDialog(page)).toBeHidden();
    await expect(trigger).toBeFocused();

    // Dialog lain: Tab tidak pernah sampai ke halaman di belakangnya (yang dibuat inert).
    await page.keyboard.press("Control+/");
    const shortcuts = page.getByRole("dialog", { name: "Pintasan keyboard" });
    await expect(shortcuts).toBeVisible();
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press("Tab");
      expect(
        await page.evaluate(() => Boolean(document.activeElement?.closest("#root"))),
        `Tab ke-${step + 1} keluar dari dialog`,
      ).toBe(false);
    }
    await page.keyboard.press("Escape");
    await expect(shortcuts).toBeHidden();
  });
});

test.describe("performa", () => {
  // Angka yang berarti hanya di atas build produksi (`E2E_PREVIEW=1`): di dev server React
  // mode dev dan transformasi Vite membuatnya melompat-lompat tergantung beban mesin (terukur
  // 66–405 ms pada kode yang sama), jadi di sana angkanya hanya dicatat.
  //
  // Pindah halaman didominasi kerja CPU sinkron (melepas editor lama dan membuat editor
  // BlockNote baru), jadi angkanya ikut beban mesin: 33 ms saat mesin senggang, 100–120 ms
  // saat sibuk, pada kode yang sama. Target (100 ms) dicatat dan dilaporkan; test baru gagal
  // di atas dua kali target, yaitu regresi yang sungguhan.
  const production = process.env.E2E_PREVIEW === "1";
  const NAVIGATION_TARGET_MS = 100;
  const NAVIGATION_GUARD_MS = 2 * NAVIGATION_TARGET_MS;
  const INP_TARGET_MS = 200;

  test("pindah ke halaman yang sudah di-cache terasa seketika, dan interaksi tetap responsif", async ({
    page,
  }) => {
    const ids = await createPages(page, "Alfa\nBeta");
    for (const [title, text] of [
      ["Alfa", "Isi halaman alfa."],
      ["Beta", "Isi halaman beta."],
    ] as const) {
      await page.goto(`/p/${ids[title]}`);
      await expectSaved(page);
      await typeInEditor(page, text);
      await expectSaved(page);
    }
    // Salinan lokal ditulis ke IndexedDB tidak seketika; beri waktu sebelum mengukur.
    await page.waitForTimeout(500);

    // Durasi setiap interaksi (klik, ketikan) menurut browser: dasar perhitungan INP.
    await page.evaluate(() => {
      const state = window as unknown as { __interactions: number[] };
      state.__interactions = [];
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & {
          interactionId?: number;
        })[]) {
          if (entry.interactionId) state.__interactions.push(entry.duration);
        }
      }).observe({
        type: "event",
        durationThreshold: 16,
        buffered: false,
      } as PerformanceObserverInit);
    });

    /** Waktu dari klik tautan di sidebar sampai judul dan isi halaman tujuan tampil. */
    const navigate = (title: string, text: string) =>
      page.evaluate(
        ({ title, text }) =>
          new Promise<number>((resolve, reject) => {
            const link = Array.from(
              document.querySelectorAll<HTMLAnchorElement>('#app-sidebar [data-section="tree"] a'),
            ).find((candidate) => candidate.textContent?.trim() === title);
            if (!link) return reject(new Error(`tautan "${title}" tidak ada`));
            const start = performance.now();
            const check = () => {
              const heading = document.querySelector<HTMLTextAreaElement>(
                'textarea[aria-label="Judul halaman"]',
              );
              const body = document.querySelector(".bn-editor")?.textContent ?? "";
              if (heading?.value === title && body.includes(text)) {
                // Satu frame lagi supaya yang dihitung adalah saat hasilnya benar-benar digambar.
                requestAnimationFrame(() => resolve(performance.now() - start));
              } else if (performance.now() - start > 5000) {
                reject(new Error(`halaman "${title}" tidak tampil dalam 5 detik`));
              } else {
                requestAnimationFrame(check);
              }
            };
            link.click();
            check();
          }),
        { title, text },
      );

    const times: number[] = [];
    for (let round = 0; round < 4; round += 1) {
      times.push(await navigate("Alfa", "Isi halaman alfa."));
      times.push(await navigate("Beta", "Isi halaman beta."));
    }
    // Putaran pertama masih menghangatkan (chunk, font); yang dinilai adalah sisanya.
    const warm = times.slice(2).sort((a, b) => a - b);
    const median = warm[Math.floor(warm.length / 2)] as number;
    const slowest = warm.at(-1) as number;

    // Interaksi sehari-hari: palet pencarian, mengetik, sidebar, navigasi dengan klik sungguhan.
    await page.keyboard.press("Control+k");
    await expect(searchInput(page)).toBeFocused();
    await page.keyboard.type("alf", { delay: 40 });
    await expect(searchDialog(page).getByRole("option").first()).toContainText("Alfa");
    await page.keyboard.press("Enter");
    await expect(titleBox(page)).toHaveValue("Alfa");
    await editor(page).click();
    await page.keyboard.type(" Tambahan kalimat untuk mengukur ketikan.", { delay: 25 });
    await page.keyboard.press("Control+\\");
    await page.keyboard.press("Control+\\");
    await sidebar(page).getByRole("link", { name: "Beta", exact: true }).click();
    await expect(titleBox(page)).toHaveValue("Beta");
    await page.waitForTimeout(300);

    const interactions = await page.evaluate(
      () => (window as unknown as { __interactions: number[] }).__interactions,
    );
    const worst = Math.max(0, ...interactions);

    console.log(
      `[performa] ${production ? "build produksi" : "dev server"}: pindah ke halaman ter-cache ` +
        `median ${median.toFixed(0)} ms, terlama ${slowest.toFixed(0)} ms ` +
        `(target ${NAVIGATION_TARGET_MS} ms); interaksi terlama ${worst.toFixed(0)} ms dari ` +
        `${interactions.length} interaksi terukur (target INP ${INP_TARGET_MS} ms)`,
    );
    if (production) {
      expect(median, "median pindah halaman").toBeLessThan(NAVIGATION_GUARD_MS);
      expect(worst, "interaksi terlama").toBeLessThan(INP_TARGET_MS);
    }
  });
});
