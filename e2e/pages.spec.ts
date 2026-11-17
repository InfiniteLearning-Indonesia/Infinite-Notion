import { E2E_API_URL, E2E_WEB_URL } from "../playwright.config";
import { expect, type Page, test } from "./fixtures";
import {
  apiPages,
  BRAND_RGB,
  createPages,
  loginAs,
  purpleTextElements,
  resetPages,
  seedPages,
} from "./helpers";

// Semua test di file ini berbagi satu workspace di database test dan mengosongkan halamannya
// di awal, jadi dijalankan bergantian (bukan paralel seperti file lain).
test.describe.configure({ mode: "default" });

const sidebar = (page: Page) => page.getByRole("complementary", { name: "Navigasi" });
const treeRows = (page: Page) => sidebar(page).locator('[data-page-row][data-section="tree"]');
const treeRow = (page: Page, title: string) => treeRows(page).filter({ hasText: title });
const favoriteRows = (page: Page) =>
  sidebar(page).locator('[data-page-row][data-section="favorites"]');
const titleBox = (page: Page) => page.getByRole("textbox", { name: "Judul halaman" });
const breadcrumb = (page: Page) => page.getByRole("navigation", { name: "Lokasi" });

/** Judul baris tree dari atas ke bawah, sesuai yang terlihat. */
async function treeTitles(page: Page): Promise<string[]> {
  return (await treeRows(page).allInnerTexts()).map((text) => text.trim());
}

async function openRowMenu(page: Page, title: string) {
  const row = treeRow(page, title);
  await row.hover();
  await row.getByRole("button", { name: "Aksi lainnya" }).click();
}

/** Menunda semua permintaan yang cocok, untuk membuktikan tampilan tidak menunggu server. */
async function delayApi(page: Page, method: string, pathPattern: RegExp, ms: number) {
  await page.route(
    (url) => url.href.startsWith(E2E_API_URL) && pathPattern.test(url.pathname),
    async (route) => {
      if (route.request().method() === method) await new Promise((r) => setTimeout(r, ms));
      await route.continue();
    },
  );
}

test.beforeEach(async ({ page }) => {
  await loginAs(page, "Citra Dewi");
  await resetPages(page);
});

test.describe("membuat halaman", () => {
  test("langsung terbuka dan siap diketik tanpa menunggu server", async ({ page }) => {
    await delayApi(page, "POST", /^\/api\/pages$/, 1500);
    await page.goto("/");
    await expect(sidebar(page).getByText("Belum ada halaman.")).toBeVisible();

    const clicked = Date.now();
    await sidebar(page).getByRole("button", { name: "Halaman baru" }).click();
    await expect(page).toHaveURL(/\/p\/[0-9a-f-]{36}$/);
    await expect(titleBox(page)).toBeFocused();
    await expect(treeRow(page, "Tanpa judul")).toBeVisible();
    // Server baru menjawab setelah 1,5 detik; semua di atas sudah terjadi jauh sebelum itu.
    expect(Date.now() - clicked).toBeLessThan(1200);

    await page.keyboard.type("Rencana kuartal");
    await expect(treeRow(page, "Rencana kuartal")).toBeVisible();
    await expect(breadcrumb(page)).toContainText("Rencana kuartal");
    await expect(page).toHaveTitle("Rencana kuartal · Infinite Notion");

    // Judul yang diketik saat halaman belum sampai di server tetap tersimpan.
    await expect
      .poll(async () => (await apiPages(page)).map((p) => p.title), { timeout: 10_000 })
      .toEqual(["Rencana kuartal"]);

    await page.reload();
    await expect(titleBox(page)).toHaveValue("Rencana kuartal");
    await expect(treeRow(page, "Rencana kuartal")).toHaveAttribute("data-active", "");
  });

  test("jika server menolak, halaman dicabut lagi dan user diberi tahu", async ({ page }) => {
    await page.route(`${E2E_API_URL}/api/pages`, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "x", details: {} } }),
      });
    });
    await page.goto("/");
    await sidebar(page).getByRole("button", { name: "Halaman baru" }).click();

    await expect(page.getByText("Halaman gagal dibuat. Coba lagi.")).toBeVisible();
    await expect(page).toHaveURL(`${E2E_WEB_URL}/`);
    await expect(treeRows(page)).toHaveCount(0);
  });

  test("halaman di dalam halaman lain: induk terbuka dan tetap terbuka setelah reload", async ({
    page,
  }) => {
    await createPages(page, "Proyek");
    await page.goto("/");

    const parent = treeRow(page, "Proyek");
    await parent.hover();
    await parent.getByRole("button", { name: "Tambah halaman di dalamnya" }).click();
    await expect(titleBox(page)).toBeFocused();
    await page.keyboard.type("Notulen");

    await expect.poll(() => treeTitles(page)).toEqual(["Proyek", "Notulen"]);
    await expect(breadcrumb(page).getByRole("link", { name: "Proyek" })).toBeVisible();
    // Anak digambar menjorok dari induknya.
    const padding = (title: string) =>
      treeRow(page, title).evaluate((el) => Number.parseFloat(getComputedStyle(el).paddingLeft));
    expect(await padding("Notulen")).toBeGreaterThan(await padding("Proyek"));

    await expect
      .poll(async () => (await apiPages(page)).find((p) => p.title === "Notulen")?.parentId)
      .toBeTruthy();

    await page.reload();
    await expect.poll(() => treeTitles(page)).toEqual(["Proyek", "Notulen"]);

    // Menutup induk menyembunyikan anaknya, dan pilihan itu juga tersimpan.
    await page.getByRole("link", { name: "Beranda" }).click();
    await treeRow(page, "Proyek")
      .getByRole("button", { name: "Tutup daftar halaman di dalamnya" })
      .click();
    await expect.poll(() => treeTitles(page)).toEqual(["Proyek"]);
    await page.reload();
    await expect(treeRow(page, "Proyek")).toBeVisible();
    await expect.poll(() => treeTitles(page)).toEqual(["Proyek"]);
  });
});

test.describe("mengubah nama", () => {
  test("lewat menu di sidebar: langsung berubah dan tersimpan", async ({ page }) => {
    const ids = await createPages(page, "Nama lama");
    await page.goto(`/p/${ids["Nama lama"]}`);
    await expect(titleBox(page)).toHaveValue("Nama lama");

    await openRowMenu(page, "Nama lama");
    await page.getByRole("menuitem", { name: "Ubah nama" }).click();
    const input = page.getByRole("textbox", { name: "Nama halaman" });
    await expect(input).toBeFocused();
    await input.fill("Nama baru");
    await input.press("Enter");

    await expect(treeRow(page, "Nama baru")).toBeVisible();
    // Judul di halaman dan breadcrumb ikut berubah.
    await expect(titleBox(page)).toHaveValue("Nama baru");
    await expect(breadcrumb(page)).toContainText("Nama baru");

    await expect
      .poll(async () => (await apiPages(page)).map((p) => p.title))
      .toEqual(["Nama baru"]);
    await page.reload();
    await expect(treeRow(page, "Nama baru")).toBeVisible();
  });

  test("Escape membatalkan tanpa mengubah apa pun", async ({ page }) => {
    await createPages(page, "Tetap");
    await page.goto("/");
    await openRowMenu(page, "Tetap");
    await page.getByRole("menuitem", { name: "Ubah nama" }).click();
    const input = page.getByRole("textbox", { name: "Nama halaman" });
    await input.fill("Tidak jadi");
    await input.press("Escape");

    await expect(treeRow(page, "Tetap")).toBeVisible();
    await expect(input).toHaveCount(0);
    expect((await apiPages(page)).map((p) => p.title)).toEqual(["Tetap"]);
  });

  test("jika simpan gagal, judul kembali dan user diberi tahu", async ({ page }) => {
    const ids = await createPages(page, "Aman");
    await page.route(`${E2E_API_URL}/api/pages/${ids.Aman}`, async (route) => {
      if (route.request().method() !== "PATCH") return route.continue();
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "INTERNAL_ERROR", message: "x", details: {} } }),
      });
    });
    await page.goto(`/p/${ids.Aman}`);
    await titleBox(page).fill("Tidak tersimpan");
    await expect(treeRow(page, "Tidak tersimpan")).toBeVisible();

    await expect(page.getByText("Nama halaman gagal disimpan. Coba lagi.")).toBeVisible();
    await expect(treeRow(page, "Aman")).toBeVisible();
  });
});

test.describe("sampah", () => {
  test("hapus menurun ke anak, bisa diurungkan dari toast", async ({ page }) => {
    const ids = await createPages(page, "Induk\n  Anak\nLain");
    await page.goto(`/p/${ids.Anak}`);
    await expect.poll(() => treeTitles(page)).toEqual(["Induk", "Anak", "Lain"]);

    await openRowMenu(page, "Induk");
    await page.getByRole("menuitem", { name: "Pindahkan ke sampah" }).click();

    await expect.poll(() => treeTitles(page)).toEqual(["Lain"]);
    // Halaman yang sedang dibuka ikut terhapus, jadi pindah ke beranda.
    await expect(page).toHaveURL(`${E2E_WEB_URL}/`);
    await expect.poll(async () => (await apiPages(page)).map((p) => p.title)).toEqual(["Lain"]);

    await page.getByRole("button", { name: "Urungkan" }).click();
    await expect(treeRow(page, "Induk")).toBeVisible();
    await expect
      .poll(async () => (await apiPages(page)).map((p) => p.title).sort())
      .toEqual(["Anak", "Induk", "Lain"]);

    await page.reload();
    await expect(treeRow(page, "Induk")).toBeVisible();
  });

  test("pulihkan dari dialog sampah mengembalikan halaman beserta anaknya", async ({ page }) => {
    await createPages(page, "Arsip\n  Lampiran");
    await page.goto("/");
    await openRowMenu(page, "Arsip");
    await page.getByRole("menuitem", { name: "Pindahkan ke sampah" }).click();
    await expect(treeRows(page)).toHaveCount(0);

    await sidebar(page).getByRole("button", { name: "Sampah" }).click();
    const dialog = page.getByRole("dialog", { name: "Sampah" });
    // Satu baris per batch: anaknya tidak ditampilkan sendiri.
    await expect(dialog.getByRole("listitem")).toHaveCount(1);
    await expect(dialog.getByRole("listitem")).toContainText("Arsip");

    await dialog.getByRole("button", { name: "Pulihkan: Arsip" }).click();
    await expect(dialog.getByText("Sampah kosong.")).toBeVisible();
    await page.keyboard.press("Escape");

    await expect(treeRow(page, "Arsip")).toBeVisible();
    await treeRow(page, "Arsip")
      .getByRole("button", { name: "Buka daftar halaman di dalamnya" })
      .click();
    await expect.poll(() => treeTitles(page)).toEqual(["Arsip", "Lampiran"]);
  });

  test("hapus permanen meminta konfirmasi dan tidak bisa dipulihkan", async ({ page }) => {
    await createPages(page, "Buang");
    await page.goto("/");
    await openRowMenu(page, "Buang");
    await page.getByRole("menuitem", { name: "Pindahkan ke sampah" }).click();

    await sidebar(page).getByRole("button", { name: "Sampah" }).click();
    const dialog = page.getByRole("dialog", { name: "Sampah" });
    await dialog.getByRole("button", { name: "Hapus permanen: Buang" }).click();

    const confirm = page.getByRole("alertdialog", { name: "Hapus permanen?" });
    await expect(confirm).toContainText("Buang");
    // Batal dulu: belum ada yang terhapus.
    await confirm.getByRole("button", { name: "Batal" }).click();
    await expect(dialog.getByRole("listitem")).toHaveCount(1);

    await dialog.getByRole("button", { name: "Hapus permanen: Buang" }).click();
    await page
      .getByRole("alertdialog", { name: "Hapus permanen?" })
      .getByRole("button", { name: "Hapus permanen" })
      .click();
    await expect(dialog.getByText("Sampah kosong.")).toBeVisible();

    // Tampilan berubah lebih dulu; tunggu sampai server benar-benar menghapusnya.
    await expect
      .poll(async () => {
        const trash = await page.request.get(`${E2E_API_URL}/api/trash`);
        return ((await trash.json()) as { pages: unknown[] }).pages;
      })
      .toEqual([]);
    // Tetap kosong setelah dialog ditutup dan dibuka lagi (bukan hanya di cache).
    await page.keyboard.press("Escape");
    await sidebar(page).getByRole("button", { name: "Sampah" }).click();
    await expect(
      page.getByRole("dialog", { name: "Sampah" }).getByText("Sampah kosong."),
    ).toBeVisible();
  });
});

test.describe("favorit", () => {
  test("ditambah dan dihapus lewat menu; tersimpan setelah reload", async ({ page }) => {
    await createPages(page, "Penting\nBiasa");
    await page.goto("/");
    await expect(sidebar(page).getByRole("heading", { name: "Favorit" })).toHaveCount(0);

    await openRowMenu(page, "Penting");
    await page.getByRole("menuitem", { name: "Tambahkan ke favorit" }).click();
    await expect(sidebar(page).getByRole("heading", { name: "Favorit" })).toBeVisible();
    await expect(favoriteRows(page)).toHaveText(["Penting"]);
    // Halamannya tetap ada di tree.
    await expect.poll(() => treeTitles(page)).toEqual(["Penting", "Biasa"]);

    await page.reload();
    await expect(favoriteRows(page)).toHaveText(["Penting"]);

    await openRowMenu(page, "Penting");
    await page.getByRole("menuitem", { name: "Hapus dari favorit" }).click();
    await expect(favoriteRows(page)).toHaveCount(0);
    await expect(sidebar(page).getByRole("heading", { name: "Favorit" })).toHaveCount(0);
  });

  test("diurutkan dengan seret dan Alt+panah; urutan tersimpan, tree tidak berubah", async ({
    page,
  }) => {
    const ids = await createPages(page, "Satu\nDua\nTiga");
    for (const [index, title] of ["Satu", "Dua", "Tiga"].entries()) {
      const response = await page.request.put(`${E2E_API_URL}/api/pages/${ids[title]}/favorite`, {
        data: { position: `a${index}` },
      });
      expect(response.ok()).toBe(true);
    }
    await page.goto("/");
    const favoriteTitles = async () =>
      (await favoriteRows(page).allInnerTexts()).map((text) => text.trim());
    await expect.poll(favoriteTitles).toEqual(["Satu", "Dua", "Tiga"]);

    // Seret "Tiga" ke atas "Satu": garis penanda ungu muncul di antara baris favorit.
    const from = await favoriteRows(page).filter({ hasText: "Tiga" }).boundingBox();
    const to = await favoriteRows(page).filter({ hasText: "Satu" }).boundingBox();
    if (!from || !to) throw new Error("baris favorit tidak terlihat");
    await page.mouse.move(from.x + 70, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(from.x + 70, from.y + from.height / 2 - 10, { steps: 4 });
    await page.mouse.move(from.x + 70, to.y + 3, { steps: 12 });
    const line = page.locator('[data-drop-indicator="line"]');
    await expect(line).toBeVisible();
    await expect(line).toHaveCSS("background-color", BRAND_RGB);
    await page.mouse.up();
    await expect(page.locator("[data-drop-indicator]")).toHaveCount(0);
    await expect.poll(favoriteTitles).toEqual(["Tiga", "Satu", "Dua"]);

    // Alt+panah bawah memindah satu langkah dan fokus tetap di baris itu.
    const tiga = favoriteRows(page).filter({ hasText: "Tiga" }).getByRole("link");
    await tiga.focus();
    await page.keyboard.press("Alt+ArrowDown");
    await expect.poll(favoriteTitles).toEqual(["Satu", "Tiga", "Dua"]);
    await expect(favoriteRows(page).filter({ hasText: "Tiga" }).getByRole("link")).toBeFocused();

    // Di ujung atas, Alt+panah atas tidak melakukan apa pun.
    await favoriteRows(page).filter({ hasText: "Satu" }).getByRole("link").focus();
    await page.keyboard.press("Alt+ArrowUp");

    // Letak halaman di tree tidak ikut berubah, dan urutan favorit tersimpan di server.
    await expect.poll(() => treeTitles(page)).toEqual(["Satu", "Dua", "Tiga"]);
    await page.reload();
    await expect.poll(favoriteTitles).toEqual(["Satu", "Tiga", "Dua"]);
  });
});

test.describe("drag-and-drop", () => {
  /** Menyeret baris `source` ke baris `target`. `zone` menentukan bagian baris yang dituju. */
  async function dragRow(
    page: Page,
    source: string,
    target: string,
    zone: "before" | "inside" | "after",
    options: { dx?: number; check?: () => Promise<void> } = {},
  ) {
    const from = await treeRow(page, source).boundingBox();
    const to = await treeRow(page, target).boundingBox();
    if (!from || !to) throw new Error("baris tidak terlihat");
    const x = from.x + 70;
    const startY = from.y + from.height / 2;
    const y = zone === "before" ? to.y + 3 : zone === "after" ? to.y + 26 : to.y + to.height / 2;

    await page.mouse.move(x, startY);
    await page.mouse.down();
    await page.mouse.move(x, startY + 10, { steps: 4 }); // lewati ambang mulai menyeret
    await page.mouse.move(x + (options.dx ?? 0), y, { steps: 12 });
    await expect(page.locator("[data-drop-indicator]")).toBeVisible();
    await options.check?.();
    await page.mouse.up();
    await expect(page.locator("[data-drop-indicator]")).toHaveCount(0);
  }

  test("mengurutkan ulang antar-sibling, dengan garis penanda ungu", async ({ page }) => {
    await createPages(page, "Satu\nDua\nTiga");
    await page.goto("/");
    await expect.poll(() => treeTitles(page)).toEqual(["Satu", "Dua", "Tiga"]);

    await dragRow(page, "Tiga", "Satu", "before", {
      check: async () => {
        const line = page.locator('[data-drop-indicator="line"]');
        expect(await line.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe(BRAND_RGB);
      },
    });
    await expect.poll(() => treeTitles(page)).toEqual(["Tiga", "Satu", "Dua"]);
    // Menyeret tidak ikut membuka halaman.
    await expect(page).toHaveURL(`${E2E_WEB_URL}/`);

    await dragRow(page, "Tiga", "Dua", "after");
    await expect.poll(() => treeTitles(page)).toEqual(["Satu", "Dua", "Tiga"]);

    await expect
      .poll(async () =>
        (await apiPages(page))
          .sort((a, b) => (a.position < b.position ? -1 : 1))
          .map((p) => p.title),
      )
      .toEqual(["Satu", "Dua", "Tiga"]);
    await page.reload();
    await expect.poll(() => treeTitles(page)).toEqual(["Satu", "Dua", "Tiga"]);
  });

  test("menjatuhkan ke sebuah halaman menjadikannya anak; menyeret ke kiri mengeluarkannya", async ({
    page,
  }) => {
    const ids = await createPages(page, "Wadah\nIsi\nPenutup");
    await page.goto("/");
    await expect(treeRows(page)).toHaveCount(3);

    await dragRow(page, "Isi", "Wadah", "inside", {
      check: async () => {
        await expect(page.locator('[data-drop-indicator="inside"]')).toBeVisible();
      },
    });
    // Induk langsung terbuka dan anaknya terlihat di bawahnya.
    await expect.poll(() => treeTitles(page)).toEqual(["Wadah", "Isi", "Penutup"]);
    await expect
      .poll(async () => (await apiPages(page)).find((p) => p.title === "Isi")?.parentId)
      .toBe(ids.Wadah);

    await page.reload();
    await expect.poll(() => treeTitles(page)).toEqual(["Wadah", "Isi", "Penutup"]);

    // Dari dalam "Wadah": jatuhkan di bawah dirinya sendiri sambil digeser ke kiri → ke akar.
    await dragRow(page, "Isi", "Penutup", "after", { dx: -40 });
    await expect
      .poll(async () => (await apiPages(page)).find((p) => p.title === "Isi")?.parentId)
      .toBeNull();
    await expect.poll(() => treeTitles(page)).toEqual(["Wadah", "Penutup", "Isi"]);
  });

  test("tidak bisa dijatuhkan ke dalam turunannya sendiri", async ({ page }) => {
    const ids = await createPages(page, "Akar\n  Cabang\n    Daun");
    await page.goto(`/p/${ids.Daun}`);
    await expect.poll(() => treeTitles(page)).toEqual(["Akar", "Cabang", "Daun"]);

    const from = await treeRow(page, "Akar").boundingBox();
    const to = await treeRow(page, "Daun").boundingBox();
    if (!from || !to) throw new Error("baris tidak terlihat");
    await page.mouse.move(from.x + 70, from.y + 14);
    await page.mouse.down();
    await page.mouse.move(from.x + 70, from.y + 24, { steps: 4 });
    await page.mouse.move(from.x + 70, to.y + 14, { steps: 10 });
    // Tempat yang tidak sah tidak diberi penanda, dan melepasnya tidak mengubah apa pun.
    await expect(page.locator("[data-drop-indicator]")).toHaveCount(0);
    await page.mouse.up();

    await expect.poll(() => treeTitles(page)).toEqual(["Akar", "Cabang", "Daun"]);
    expect((await apiPages(page)).find((p) => p.title === "Akar")?.parentId).toBeNull();
  });
});

test.describe("tampilan", () => {
  test("alamat langsung ke halaman dalam: leluhur terbuka, baris aktif bergaris ungu, tanpa teks ungu", async ({
    page,
  }) => {
    const ids = await createPages(page, "Divisi\n  Tim\n    Rapat senin\nLainnya");
    await page.goto(`/p/${ids["Rapat senin"]}`);

    await expect.poll(() => treeTitles(page)).toEqual(["Divisi", "Tim", "Rapat senin", "Lainnya"]);
    const active = treeRow(page, "Rapat senin");
    await expect(active).toHaveAttribute("data-active", "");
    const indicator = active.locator("span[aria-hidden='true']").first();
    expect(
      await indicator.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { background: cs.backgroundColor, opacity: cs.opacity };
      }),
    ).toEqual({ background: BRAND_RGB, opacity: "1" });

    await expect(breadcrumb(page)).toContainText("Infinite Learning");
    await expect(breadcrumb(page).getByRole("link", { name: "Divisi" })).toBeVisible();
    await expect(breadcrumb(page).getByRole("link", { name: "Tim" })).toBeVisible();
    expect(await purpleTextElements(page)).toEqual([]);

    // Breadcrumb membawa ke induknya.
    await breadcrumb(page).getByRole("link", { name: "Tim" }).click();
    await expect(page).toHaveURL(`${E2E_WEB_URL}/p/${ids.Tim}`);
    await expect(titleBox(page)).toHaveValue("Tim");
  });

  test("tema gelap: tidak ada teks ungu di sidebar, halaman, maupun menu", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    const ids = await createPages(page, "Gelap");
    await page.goto(`/p/${ids.Gelap}`);
    await expect(page.locator("html")).toHaveClass(/dark/);
    await openRowMenu(page, "Gelap");
    await expect(page.getByRole("menuitem", { name: "Ubah nama" })).toBeVisible();
    expect(await purpleTextElements(page)).toEqual([]);
  });

  test("alamat halaman yang tidak ada menampilkan pesan di dalam app shell", async ({ page }) => {
    await page.goto("/p/019a0000-0000-7000-8000-0000000000ff");
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    await expect(sidebar(page)).toBeVisible();
  });
});

test.describe("sinkron antar-browser", () => {
  test("buat, ubah nama, pindah, hapus, dan pulihkan muncul di browser lain tanpa reload", async ({
    page,
    browser,
  }) => {
    const otherContext = await browser.newContext({ baseURL: E2E_WEB_URL });
    const other = await otherContext.newPage();
    try {
      await loginAs(other, "Bima Sakti");
      await createPages(page, "Sudah ada");
      await other.goto("/");
      await expect(treeRow(other, "Sudah ada")).toBeVisible();
      await page.goto("/");

      // Buat + ketik judul di browser pertama.
      await sidebar(page).getByRole("button", { name: "Halaman baru" }).click();
      await expect(titleBox(page)).toBeFocused();
      await page.keyboard.type("Dari Citra");
      await expect(treeRow(other, "Dari Citra")).toBeVisible();

      // Ubah nama.
      await titleBox(page).fill("Diubah Citra");
      await expect(treeRow(other, "Diubah Citra")).toBeVisible();
      await expect(treeRow(other, "Dari Citra")).toHaveCount(0);

      // Pindah: jadikan anak "Sudah ada" lewat API milik browser pertama.
      const pages = await apiPages(page);
      const moved = pages.find((p) => p.title === "Diubah Citra");
      const parent = pages.find((p) => p.title === "Sudah ada");
      const response = await page.request.post(`${E2E_API_URL}/api/pages/${moved?.id}/move`, {
        data: { parentId: parent?.id, position: "a0" },
      });
      expect(response.status()).toBe(200);
      await expect(
        treeRow(other, "Sudah ada").getByRole("button", {
          name: "Buka daftar halaman di dalamnya",
        }),
      ).toBeVisible();
      await expect.poll(() => treeTitles(other)).toEqual(["Sudah ada"]);

      // Hapus induknya: hilang dari browser kedua.
      await openRowMenu(page, "Sudah ada");
      await page.getByRole("menuitem", { name: "Pindahkan ke sampah" }).click();
      await expect(treeRows(other)).toHaveCount(0);

      // Urungkan: kembali di browser kedua.
      await page.getByRole("button", { name: "Urungkan" }).click();
      await expect(treeRow(other, "Sudah ada")).toBeVisible();
    } finally {
      await otherContext.close();
    }
  });

  test("halaman yang sedang dibuka diubah namanya oleh orang lain: judul ikut berubah", async ({
    page,
    browser,
  }) => {
    const ids = await createPages(page, "Milik bersama");
    await page.goto(`/p/${ids["Milik bersama"]}`);
    await expect(titleBox(page)).toHaveValue("Milik bersama");

    const otherContext = await browser.newContext({ baseURL: E2E_WEB_URL });
    const other = await otherContext.newPage();
    try {
      await loginAs(other, "Bima Sakti");
      const response = await other.request.patch(
        `${E2E_API_URL}/api/pages/${ids["Milik bersama"]}`,
        { data: { title: "Diubah Bima" } },
      );
      expect(response.status()).toBe(200);
    } finally {
      await otherContext.close();
    }

    await expect(titleBox(page)).toHaveValue("Diubah Bima");
    await expect(breadcrumb(page)).toContainText("Diubah Bima");
  });
});

test.describe("2.000 halaman", () => {
  test.setTimeout(120_000);

  /** Mencatat lama tiap frame selama `action` berjalan, lalu mengembalikan persentil ke-95. */
  async function frameP95(page: Page, action: () => Promise<void>): Promise<number> {
    await page.evaluate(() => {
      const frames: number[] = [];
      let last = performance.now();
      let running = true;
      const tick = (now: number) => {
        frames.push(now - last);
        last = now;
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      Object.assign(window, {
        __stopFrames: () => {
          running = false;
          return frames;
        },
      });
    });
    await action();
    const frames = await page.evaluate(() =>
      (window as unknown as { __stopFrames: () => number[] }).__stopFrames(),
    );
    const sorted = [...frames].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.95)] ?? 0;
  }

  test("sidebar tetap ringan: hanya baris terlihat yang dipasang, gulir dan seret lancar", async ({
    page,
  }, testInfo) => {
    await seedPages(page, 2000, "Uji");
    await page.goto("/");
    await expect(treeRow(page, "Uji 0001")).toBeVisible();

    // Virtualisasi: dari 2.000 halaman, yang ada di DOM hanya yang terlihat (plus cadangan).
    const mounted = await treeRows(page).count();
    expect(mounted).toBeGreaterThan(5);
    expect(mounted).toBeLessThan(80);

    const scroller = sidebar(page).locator(".overflow-y-auto");
    // Gulir biasa: satu "klik" roda mouse per langkah.
    const scrollP95 = await frameP95(page, async () => {
      const box = await scroller.boundingBox();
      if (!box) throw new Error("daftar tidak terlihat");
      await page.mouse.move(box.x + 100, box.y + 200);
      for (let i = 0; i < 80; i++) await page.mouse.wheel(0, 120);
      await expect(treeRow(page, "Uji 0330")).toBeVisible();
    });

    // Gulir sangat cepat: tiap langkah mengganti seluruh baris yang terlihat.
    const flingP95 = await frameP95(page, async () => {
      const box = await scroller.boundingBox();
      if (!box) throw new Error("daftar tidak terlihat");
      await page.mouse.move(box.x + 100, box.y + 200);
      for (let i = 0; i < 70; i++) await page.mouse.wheel(0, 1000);
      await expect(treeRow(page, "Uji 2000")).toBeVisible();
    });

    // Menyeret dari bawah ke atas sejauh beberapa ratus piksel.
    const dragP95 = await frameP95(page, async () => {
      const from = await treeRow(page, "Uji 2000").boundingBox();
      if (!from) throw new Error("baris terakhir tidak terlihat");
      await page.mouse.move(from.x + 70, from.y + 14);
      await page.mouse.down();
      await page.mouse.move(from.x + 70, from.y + 2, { steps: 4 });
      await page.mouse.move(from.x + 70, from.y - 300, { steps: 60 });
      await expect(page.locator("[data-drop-indicator]")).toBeVisible();
      await page.mouse.up();
    });

    testInfo.annotations.push({
      type: "performa",
      description: `baris di DOM: ${mounted}; frame p95 gulir biasa ${scrollP95.toFixed(1)} ms, gulir sangat cepat ${flingP95.toFixed(1)} ms, seret ${dragP95.toFixed(1)} ms`,
    });
    console.log(
      `[2.000 halaman] baris di DOM: ${mounted}; frame p95 gulir biasa ${scrollP95.toFixed(1)} ms, gulir sangat cepat ${flingP95.toFixed(1)} ms, seret ${dragP95.toFixed(1)} ms`,
    );
    // Batas waktu frame hanya bermakna di build produksi (`E2E_PREVIEW=1`). Di dev server
    // React mode dev dan transformasi Vite membuat angkanya melompat-lompat tergantung beban
    // mesin (terukur 33–300 ms pada kode yang sama), jadi di sana angkanya hanya dicatat.
    // Virtualisasi (jumlah baris di DOM) tetap diperiksa di kedua mode.
    if (process.env.E2E_PREVIEW === "1") {
      expect(scrollP95).toBeLessThan(50);
      expect(flingP95).toBeLessThan(80);
      expect(dragP95).toBeLessThan(50);
    }

    // Pemindahan tadi benar-benar tersimpan: halaman terakhir bukan lagi yang paling akhir.
    await expect
      .poll(async () => {
        const ordered = (await apiPages(page)).sort((a, b) => (a.position < b.position ? -1 : 1));
        return ordered.at(-1)?.title;
      })
      .not.toBe("Uji 2000");

    // Membuat halaman baru di daftar sepanjang ini tetap seketika dan barisnya terlihat.
    await page.getByRole("main").getByRole("button", { name: "Halaman baru" }).click();
    await expect(titleBox(page)).toBeFocused();
    await page.keyboard.type("Paling baru");
    await expect(treeRow(page, "Paling baru")).toBeVisible();
  });
});
