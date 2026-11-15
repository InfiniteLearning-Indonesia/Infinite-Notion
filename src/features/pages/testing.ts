import { generateKeyBetween, generateNKeysBetween } from "fractional-indexing";
import type { Page } from "./types";

// Pembantu untuk test unit fitur halaman.

let lastPosition: string | null = null;

/** Halaman tiruan. `id` pendek supaya test mudah dibaca; server memakai UUID. */
export function makePage(id: string, overrides: Partial<Page> = {}): Page {
  // Posisi harus kunci fractional-index yang sah, seperti yang dibuat aplikasi.
  lastPosition = generateKeyBetween(lastPosition, null);
  return {
    id,
    parentId: null,
    title: id,
    icon: null,
    coverUrl: null,
    position: lastPosition,
    createdBy: null,
    updatedBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/**
 * Membuat daftar halaman dari gambar tree berindentasi dua spasi, urut sesuai penulisan:
 *
 *   pagesFrom(`
 *     a
 *       a1
 *     b
 *   `)
 */
export function pagesFrom(outline: string): Page[] {
  const pages: Page[] = [];
  const parents: string[] = [];
  const lines = outline.split("\n").filter((line) => line.trim().length > 0);
  const baseIndent = Math.min(...lines.map((line) => line.length - line.trimStart().length));
  const positions = generateNKeysBetween(null, null, lines.length);
  lines.forEach((line, index) => {
    const depth = (line.length - line.trimStart().length - baseIndent) / 2;
    const id = line.trim();
    parents.length = depth;
    pages.push(
      makePage(id, {
        parentId: parents[depth - 1] ?? null,
        position: positions[index] as string,
      }),
    );
    parents[depth] = id;
  });
  return pages;
}
