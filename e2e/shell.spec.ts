import { expect, type Page, test } from "./fixtures";
import { BRAND_RGB, loginAs } from "./helpers";

async function openShell(page: Page, name = "Dewi Lestari") {
  await loginAs(page, name);
  await page.goto("/");
  await expect(page.getByRole("complementary", { name: "Navigasi" })).toBeVisible();
}

const sidebarWidth = (page: Page) =>
  page
    .getByRole("complementary", { name: "Navigasi" })
    .evaluate((el) => el.getBoundingClientRect().width);

const contentLeft = (page: Page) =>
  page.getByRole("main").evaluate((el) => el.getBoundingClientRect().left);

test.describe("sidebar", () => {
  test("lebar bawaan 240px dan konten berada tepat di sebelahnya", async ({ page }) => {
    await openShell(page);
    expect(await sidebarWidth(page)).toBe(240);
    expect(await contentLeft(page)).toBe(240);
  });

  test("item aktif ditandai garis ungu, teksnya tetap bukan ungu", async ({ page }) => {
    await openShell(page);
    const home = page.getByRole("link", { name: "Beranda" });
    await expect(home).toHaveAttribute("data-status", "active");
    const indicator = home.locator("span[aria-hidden='true']").first();
    expect(
      await indicator.evaluate((el) => {
        const cs = getComputedStyle(el);
        return { background: cs.backgroundColor, opacity: cs.opacity };
      }),
    ).toEqual({ background: BRAND_RGB, opacity: "1" });
    expect(await home.evaluate((el) => getComputedStyle(el).color)).not.toBe(BRAND_RGB);
  });

  test("ditutup dan dibuka lewat tombol; status tersimpan setelah reload", async ({ page }) => {
    await openShell(page);
    const sidebar = page.getByRole("complementary", { name: "Navigasi", includeHidden: true });

    await page.getByRole("button", { name: "Tutup sidebar" }).click();
    await expect(sidebar).toHaveAttribute("inert", "");
    await expect.poll(() => contentLeft(page)).toBe(0);
    // Sidebar benar-benar keluar layar, bukan hanya transparan.
    await expect
      .poll(() => sidebar.evaluate((el) => el.getBoundingClientRect().right))
      .toBeLessThanOrEqual(0);

    await page.reload();
    await expect(page.getByRole("button", { name: "Buka sidebar" })).toBeVisible();
    await expect.poll(() => contentLeft(page)).toBe(0);

    await page.getByRole("button", { name: "Buka sidebar" }).click();
    await expect(page.getByRole("complementary", { name: "Navigasi" })).toBeVisible();
    await expect.poll(() => contentLeft(page)).toBe(240);
  });

  test("Ctrl+\\ membuka-tutup sidebar", async ({ page }) => {
    await openShell(page);
    await page.keyboard.press("Control+\\");
    await expect(page.getByRole("button", { name: "Buka sidebar" })).toBeVisible();
    await page.keyboard.press("Control+\\");
    await expect(page.getByRole("button", { name: "Tutup sidebar" })).toBeVisible();
  });

  test("lebar diubah dengan menggeser pegangan dan tersimpan setelah reload", async ({ page }) => {
    await openShell(page);
    await page.mouse.move(240, 300);
    await page.mouse.down();
    await page.mouse.move(300, 300, { steps: 6 });
    await page.mouse.move(330, 310, { steps: 6 });
    await page.mouse.up();

    expect(await sidebarWidth(page)).toBe(330);
    expect(await contentLeft(page)).toBe(330);

    await page.reload();
    await expect(page.getByRole("complementary", { name: "Navigasi" })).toBeVisible();
    expect(await sidebarWidth(page)).toBe(330);
    expect(await contentLeft(page)).toBe(330);
  });

  test("lebar dibatasi 200–480px saat digeser terlalu jauh", async ({ page }) => {
    await openShell(page);
    await page.mouse.move(240, 300);
    await page.mouse.down();
    await page.mouse.move(900, 300, { steps: 8 });
    await page.mouse.up();
    expect(await sidebarWidth(page)).toBe(480);

    await page.mouse.move(480, 300);
    await page.mouse.down();
    await page.mouse.move(20, 300, { steps: 8 });
    await page.mouse.up();
    expect(await sidebarWidth(page)).toBe(200);
  });

  test("lebar bisa diubah dengan keyboard pada pegangan", async ({ page }) => {
    await openShell(page);
    const handle = page.getByRole("separator", { name: "Ubah lebar sidebar" });
    await handle.focus();
    await expect(handle).toHaveAttribute("aria-valuenow", "240");
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("ArrowRight");
    await expect(handle).toHaveAttribute("aria-valuenow", "272");
    expect(await sidebarWidth(page)).toBe(272);
    await page.keyboard.press("Home");
    await expect(handle).toHaveAttribute("aria-valuenow", "200");
    await page.keyboard.press("End");
    await expect(handle).toHaveAttribute("aria-valuenow", "480");
  });
});

test.describe("tema", () => {
  test("favicon dan warna tab mengikuti tema perangkat", async ({ page }) => {
    await page.goto("/login");
    for (const scheme of ["light", "dark"] as const) {
      await page.emulateMedia({ colorScheme: scheme });
      const media = `(prefers-color-scheme: ${scheme})`;
      const color = page.locator(`meta[name="theme-color"][media="${media}"]`);
      await expect(color).toHaveAttribute("content", scheme === "dark" ? "#171717" : "#ffffff");
      const icons = await page
        .locator(`link[rel="icon"][media="${media}"], link[rel="apple-touch-icon"]`)
        .evaluateAll(async (links: HTMLLinkElement[]) =>
          Promise.all(
            links.map(async (link) => {
              const image = new Image();
              image.src = link.href;
              await image.decode();
              return `${image.naturalWidth}x${image.naturalHeight}`;
            }),
          ),
        );
      expect(icons.sort()).toEqual(["16x16", "180x180", "32x32"]);
    }
  });

  test("pilihan Gelap langsung berlaku dan tersimpan", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openShell(page);
    const html = page.locator("html");
    await expect(html).not.toHaveClass(/dark/);
    const lightBackground = await page.evaluate(
      () => getComputedStyle(document.body).backgroundColor,
    );

    await page.getByRole("button", { name: "Menu akun" }).click();
    await page.getByRole("menuitemradio", { name: "Gelap" }).click();
    await expect(html).toHaveClass(/dark/);
    expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).not.toBe(
      lightBackground,
    );

    await page.reload();
    await expect(html).toHaveClass(/dark/);
  });

  test("tema gelap terpasang sebelum JavaScript aplikasi berjalan (tanpa kedipan)", async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: "light" });
    await openShell(page);
    await page.getByRole("button", { name: "Menu akun" }).click();
    await page.getByRole("menuitemradio", { name: "Gelap" }).click();
    await expect(page.locator("html")).toHaveClass(/dark/);

    // Blokir bundle aplikasi: jika kelas dark tetap ada, yang memasangnya adalah
    // skrip kecil di index.html, yang berjalan sebelum halaman digambar.
    await page.route("**/src/main.tsx*", (route) => route.abort());
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.locator("html")).toHaveClass(/dark/);
  });

  test("Ikuti sistem mengikuti preferensi perangkat", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openShell(page);
    const html = page.locator("html");
    await expect(html).toHaveClass(/dark/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html).not.toHaveClass(/dark/);
  });
});

test.describe("layar sempit", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("sidebar awalnya tertutup, terbuka menutupi konten, dan tertutup saat latar diketuk", async ({
    page,
  }) => {
    await loginAs(page, "Eka Pratama");
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Selamat datang, Eka" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Buka sidebar" })).toBeVisible();
    expect(await contentLeft(page)).toBe(0);

    await page.getByRole("button", { name: "Buka sidebar" }).click();
    await expect(page.getByRole("complementary", { name: "Navigasi" })).toBeVisible();
    // Konten tidak bergeser: sidebar melayang di atasnya.
    expect(await contentLeft(page)).toBe(0);

    await page.mouse.click(370, 400);
    await expect(page.getByRole("button", { name: "Buka sidebar" })).toBeVisible();
  });
});
