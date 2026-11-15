import { expect, test } from "@playwright/test";
import { E2E_API_URL } from "../playwright.config";
import { BRAND_RGB, loginAs, purpleTextElements, uniqueEmail } from "./helpers";

test.describe("belum masuk", () => {
  test("beranda dialihkan ke halaman masuk berbahasa Indonesia", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole("heading", { name: "Masuk ke Infinite Notion" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Masuk dengan Google" })).toBeEnabled();
    await expect(page.locator("html")).toHaveAttribute("lang", "id");
  });

  test("alamat dengan query diingat sebagai tujuan setelah login", async ({ page }) => {
    await page.goto("/?tab=1");
    await expect(page).toHaveURL(/\/login\?redirect=%2F%3Ftab%3D1$/);
  });

  test("tombol Google membawa ke Google dengan redirect_uri milik API", async ({ page }) => {
    // Google ditiru supaya test tidak keluar ke internet; yang diperiksa adalah URL tujuannya.
    await page.route("https://accounts.google.com/**", (route) =>
      route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<title>Google tiruan</title>",
      }),
    );
    await page.goto("/login");
    await page.getByRole("button", { name: "Masuk dengan Google" }).click();
    await page.waitForURL(/accounts\.google\.com/);

    const url = new URL(page.url());
    expect(url.pathname).toBe("/o/oauth2/v2/auth");
    expect(url.searchParams.get("redirect_uri")).toBe(`${E2E_API_URL}/api/auth/callback/google`);
    expect(url.searchParams.get("client_id")).toBe("e2e-client-id");
    expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual([
      "email",
      "openid",
      "profile",
    ]);
  });

  test("akun yang ditolak melihat pesan yang jelas", async ({ page }) => {
    await page.goto("/login?error=email_not_allowed");
    await expect(page.getByRole("alert")).toHaveText(
      "Akun Google ini tidak diizinkan masuk ke Infinite Notion.",
    );
  });

  test("font Inter termuat dan tidak ada teks ungu", async ({ page }) => {
    await page.goto("/login");
    const heading = page.getByRole("heading", { name: "Masuk ke Infinite Notion" });
    await expect(heading).toBeVisible();
    expect(await heading.evaluate((el) => getComputedStyle(el).fontFamily)).toContain(
      "Inter Variable",
    );
    await page.evaluate(() => document.fonts.ready);
    expect(await page.evaluate(() => document.fonts.check('16px "Inter Variable"'))).toBe(true);
    expect(await purpleTextElements(page)).toEqual([]);
  });

  test("focus ring tombol memakai ungu brand", async ({ page }) => {
    await page.goto("/login");
    const button = page.getByRole("button", { name: "Masuk dengan Google" });
    await expect(button).toBeVisible();
    await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await expect
      .poll(() => button.evaluate((el) => getComputedStyle(el).borderColor))
      .toBe(BRAND_RGB);
  });
});

test.describe("sudah masuk", () => {
  test("masuk, melihat app shell, dan sesi bertahan setelah reload", async ({ page }) => {
    await loginAs(page, "Alya Putri");
    await page.goto("/");

    await expect(page.getByRole("heading", { name: "Selamat datang, Alya" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Menu akun" })).toContainText("Alya Putri");
    await expect(page.getByRole("navigation", { name: "Lokasi" })).toContainText(
      "Infinite Learning",
    );

    await page.reload();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Selamat datang, Alya" })).toBeVisible();
    expect(await purpleTextElements(page)).toEqual([]);
  });

  test("halaman masuk dialihkan ke beranda", async ({ page }) => {
    await loginAs(page, "Bima Sakti");
    await page.goto("/login");
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole("heading", { name: "Selamat datang, Bima" })).toBeVisible();
  });

  test("menu akun menampilkan identitas, lalu Keluar mengakhiri sesi", async ({ page }) => {
    const email = uniqueEmail("citra");
    await loginAs(page, "Citra Dewi", email);
    await page.goto("/");

    await page.getByRole("button", { name: "Menu akun" }).click();
    const menu = page.getByRole("menu");
    await expect(menu).toContainText("Citra Dewi");
    await expect(menu).toContainText(email);

    await page.getByRole("menuitem", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login$/);

    // Sesi benar-benar berakhir di server, bukan hanya di tampilan.
    await page.goto("/");
    await expect(page).toHaveURL(/\/login$/);
    const me = await page.request.get(`${E2E_API_URL}/api/me`);
    expect(me.status()).toBe(401);
  });
});
