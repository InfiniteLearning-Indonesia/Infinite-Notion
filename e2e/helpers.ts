import { expect, type Page } from "@playwright/test";
import { E2E_API_URL } from "../playwright.config";

export const BRAND_RGB = "rgb(138, 61, 255)";

let counter = 0;

/** Email unik per pemanggilan, supaya test yang berjalan paralel tidak berbagi user. */
export function uniqueEmail(prefix: string): string {
  counter += 1;
  return `${prefix}-${process.pid}-${Date.now()}-${counter}@contoh.id`;
}

/** Login lewat endpoint khusus test di backend; cookie sesinya tersimpan di konteks browser. */
export async function loginAs(page: Page, name: string, email = uniqueEmail("user")) {
  const response = await page.request.post(`${E2E_API_URL}/api/test/login`, {
    data: { email, name },
  });
  expect(response.status(), "login test harus berhasil").toBe(200);
  return { email, name };
}

/** Daftar tag elemen berteks yang warnanya ungu brand. Harus selalu kosong. */
export async function purpleTextElements(page: Page): Promise<string[]> {
  return page.evaluate((brand) => {
    const probe = document.createElement("span");
    probe.style.color = brand;
    document.body.append(probe);
    const brandColor = getComputedStyle(probe).color;
    probe.remove();
    return Array.from(document.querySelectorAll("body *"))
      .filter((el) => {
        const ownText = Array.from(el.childNodes).some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
        );
        return ownText && getComputedStyle(el).color === brandColor;
      })
      .map((el) => `${el.tagName}: ${el.textContent?.trim().slice(0, 40)}`);
  }, BRAND_RGB);
}
