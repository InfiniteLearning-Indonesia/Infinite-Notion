import { expect, type Page } from "@playwright/test";
import { generateNKeysBetween } from "fractional-indexing";
import { v7 as uuidv7 } from "uuid";
import { E2E_API_URL } from "../playwright.config";

export const BRAND_RGB = "rgb(138, 61, 255)";

let counter = 0;

/** Email unik per pemanggilan, supaya test yang berjalan paralel tidak berbagi user. */
export function uniqueEmail(prefix: string): string {
  counter += 1;
  return `${prefix}-${process.pid}-${Date.now()}-${counter}@contoh.id`;
}

/**
 * Login lewat endpoint khusus test di backend; cookie sesinya tersimpan di konteks browser.
 * Emailnya otomatis didaftarkan ke daftar akun, kecuali `allowed: false`.
 */
export async function loginAs(
  page: Page,
  name: string,
  email = uniqueEmail("user"),
  options: { allowed?: boolean } = {},
) {
  const response = await page.request.post(`${E2E_API_URL}/api/test/login`, {
    data: { email, name, ...options },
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

export type ApiPage = {
  id: string;
  parentId: string | null;
  title: string;
  position: string;
};

/** Mengosongkan semua halaman workspace lewat endpoint khusus test. */
export async function resetPages(page: Page): Promise<void> {
  const response = await page.request.post(`${E2E_API_URL}/api/test/pages/reset`, { data: {} });
  expect(response.status(), "reset halaman harus berhasil").toBe(200);
}

/**
 * Mengosongkan hitungan percobaan password link view. Semua browser e2e datang dari alamat
 * yang sama, jadi tanpa ini batas percobaan per alamat cepat habis.
 */
export async function resetShareLimits(page: Page): Promise<void> {
  const response = await page.request.post(`${E2E_API_URL}/api/test/share/reset-limits`, {
    data: {},
  });
  expect(response.status(), "reset batas link view harus berhasil").toBe(200);
}

/** Mengisi `count` halaman di akar sekaligus, berjudul "<prefix> 0001" dan seterusnya. */
export async function seedPages(page: Page, count: number, titlePrefix: string): Promise<void> {
  const response = await page.request.post(`${E2E_API_URL}/api/test/pages/seed`, {
    data: { count, titlePrefix },
  });
  expect(response.status(), "seed halaman harus berhasil").toBe(200);
}

/** Daftar halaman aktif menurut server (bukan menurut tampilan). */
export async function apiPages(page: Page): Promise<ApiPage[]> {
  const response = await page.request.get(`${E2E_API_URL}/api/pages`);
  expect(response.status()).toBe(200);
  return ((await response.json()) as { pages: ApiPage[] }).pages;
}

/**
 * Membuat halaman lewat API dari gambar tree berindentasi dua spasi, urut sesuai penulisan.
 * Mengembalikan ID per judul. Butuh sesi (panggil `loginAs` dulu).
 */
export async function createPages(page: Page, outline: string): Promise<Record<string, string>> {
  const lines = outline.split("\n").filter((line) => line.trim().length > 0);
  const baseIndent = Math.min(...lines.map((line) => line.length - line.trimStart().length));
  const positions = generateNKeysBetween(null, null, lines.length);
  const ids: Record<string, string> = {};
  const parents: string[] = [];

  for (const [index, line] of lines.entries()) {
    const depth = (line.length - line.trimStart().length - baseIndent) / 2;
    const title = line.trim();
    const id = uuidv7();
    parents.length = depth;
    const response = await page.request.post(`${E2E_API_URL}/api/pages`, {
      data: { id, parentId: parents[depth - 1] ?? null, title, position: positions[index] },
    });
    expect(response.status(), `membuat "${title}" harus berhasil`).toBe(201);
    ids[title] = id;
    parents[depth] = id;
  }
  return ids;
}
