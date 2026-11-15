import { generateKeyBetween } from "fractional-indexing";
import type { Page } from "./types";

/**
 * Posisi baru di antara dua sibling (`null` = ujung daftar).
 *
 * Dua client bisa saja membuat posisi yang sama, dan `generateKeyBetween` menolak membuat
 * kunci di antara dua nilai kembar. Dalam kasus langka itu halaman ditaruh tepat setelah
 * `before`; urutannya tetap pasti karena posisi kembar diputuskan dengan ID.
 */
export function positionBetween(before: string | null, after: string | null): string {
  try {
    return generateKeyBetween(before, after);
  } catch {
    try {
      return generateKeyBetween(before, null);
    } catch {
      // `before` bukan kunci yang sah (data lama atau rusak): mulai dari awal.
      return generateKeyBetween(null, null);
    }
  }
}

/** Posisi di ujung akhir daftar sibling yang sudah terurut. */
export function positionAtEnd(siblings: readonly Pick<Page, "position">[]): string {
  return positionBetween(siblings.at(-1)?.position ?? null, null);
}

/**
 * Posisi untuk menyisipkan pada `index` di daftar sibling yang sudah terurut
 * (0 = paling awal, `siblings.length` = paling akhir).
 */
export function positionAtIndex(
  siblings: readonly Pick<Page, "position">[],
  index: number,
): string {
  const at = Math.max(0, Math.min(index, siblings.length));
  return positionBetween(siblings[at - 1]?.position ?? null, siblings[at]?.position ?? null);
}
