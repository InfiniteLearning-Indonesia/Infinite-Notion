// Aturan memindah favorit di dalam bagian Favorit sidebar. Murni, supaya bisa diuji tanpa DOM.
//
// Tujuan dinyatakan sebagai "taruh tepat sebelum favorit X" (`beforeId`, `null` = paling
// akhir), bukan indeks: daftar yang tampil di sidebar hanya memuat favorit yang halamannya
// ada di tree, sehingga indeksnya bisa berbeda dari daftar di cache.

export type FavoriteTarget = { beforeId: string | null };

/** Celah terdekat dengan posisi pointer, dalam satuan baris favorit (0 = tepi atas yang pertama). */
export function favoriteGapAt(rowOffset: number, count: number): number {
  return Math.max(0, Math.min(count, Math.round(rowOffset)));
}

/**
 * Tujuan saat favorit `id` dijatuhkan di celah `gap` daftar `shown` (0 = sebelum yang pertama,
 * `shown.length` = setelah yang terakhir). `null` jika tidak ada yang berubah: dijatuhkan tepat
 * di atas atau di bawah dirinya sendiri.
 */
export function favoriteDropTarget(
  shown: readonly string[],
  id: string,
  gap: number,
): FavoriteTarget | null {
  const current = shown.indexOf(id);
  if (current < 0 || gap === current || gap === current + 1) return null;
  return { beforeId: shown[gap] ?? null };
}

/** Tujuan untuk Alt+panah atas/bawah; `null` jika sudah di ujung. */
export function favoriteKeyboardTarget(
  shown: readonly string[],
  id: string,
  direction: "up" | "down",
): FavoriteTarget | null {
  const current = shown.indexOf(id);
  if (current < 0) return null;
  if (direction === "up") {
    return current > 0 ? { beforeId: shown[current - 1] ?? null } : null;
  }
  return current < shown.length - 1 ? { beforeId: shown[current + 2] ?? null } : null;
}
