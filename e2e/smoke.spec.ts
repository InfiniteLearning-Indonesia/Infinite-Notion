import { expect, test } from "@playwright/test";

const BRAND_RGB = "rgb(138, 61, 255)";

test("beranda tampil dengan font Inter dan tombol shadcn", async ({ page }) => {
  await page.goto("/");
  const heading = page.getByRole("heading", { name: "Infinite Notion" });
  await expect(heading).toBeVisible();

  // Font Inter benar-benar termuat, bukan hanya tertulis di CSS.
  const fontFamily = await heading.evaluate((el) => getComputedStyle(el).fontFamily);
  expect(fontFamily).toContain("Inter Variable");
  await page.evaluate(() => document.fonts.ready);
  expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"'))).toBe(true);

  // Tombol utama memakai warna primary (hitam), bukan ungu, dan bukan tanpa gaya.
  const button = page.getByRole("link", { name: "Buka halaman masuk" });
  const style = await button.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { background: cs.backgroundColor, color: cs.color };
  });
  expect(style.background).not.toBe("rgba(0, 0, 0, 0)");
  expect(style.background).not.toBe(BRAND_RGB);
});

test("tidak ada teks berwarna ungu brand di beranda dan halaman masuk", async ({ page }) => {
  for (const path of ["/", "/login"]) {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    const purpleText = await page.evaluate((brand) => {
      const probe = document.createElement("span");
      probe.style.color = brand;
      document.body.append(probe);
      const brandColor = getComputedStyle(probe).color;
      probe.remove();
      return Array.from(document.querySelectorAll("body *"))
        .filter((el) => el.textContent?.trim() && getComputedStyle(el).color === brandColor)
        .map((el) => el.tagName);
    }, BRAND_RGB);
    expect(purpleText, `teks ungu di ${path}`).toEqual([]);
  }
});

test("navigasi beranda → masuk → beranda tanpa reload halaman", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(() => {
    (window as unknown as { __tetapSama: boolean }).__tetapSama = true;
  });
  await page.getByRole("link", { name: "Buka halaman masuk" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Masuk dengan Google" })).toBeDisabled();
  await page.getByRole("link", { name: "Kembali ke beranda" }).click();
  await expect(page.getByRole("heading", { name: "Infinite Notion" })).toBeVisible();
  // Penanda di window masih ada berarti navigasi terjadi di sisi client (SPA).
  expect(
    await page.evaluate(() => (window as unknown as { __tetapSama?: boolean }).__tetapSama),
  ).toBe(true);
});

test("alamat tak dikenal menampilkan halaman tidak ditemukan", async ({ page }) => {
  await page.goto("/alamat-yang-tidak-ada");
  await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
});

test("focus ring memakai ungu brand", async ({ page }) => {
  await page.goto("/");
  const button = page.getByRole("link", { name: "Buka halaman masuk" });
  await expect(button).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(button).toBeFocused();
  // Border fokus = --ring = ungu brand. Di-poll karena warnanya bertransisi.
  await expect
    .poll(() => button.evaluate((el) => getComputedStyle(el).borderColor))
    .toBe(BRAND_RGB);
});
