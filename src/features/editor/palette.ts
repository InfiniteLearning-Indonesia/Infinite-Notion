/**
 * Warna cursor dan lingkar avatar kolaborator. Ini data, bukan token tema: nilainya dikirim
 * ke peserta lain lewat awareness, jadi harus berupa warna konkret yang sama di tema terang
 * maupun gelap. Semuanya cukup gelap untuk label nama berteks putih (kontras di atas 4.5:1).
 * Ungu brand ada di urutan pertama.
 */
export const CURSOR_COLORS = [
  "#8a3dff",
  "#2563eb",
  "#0f766e",
  "#15803d",
  "#c2410c",
  "#dc2626",
  "#db2777",
  "#a16207",
] as const;

/** Warna tetap untuk seorang user: ID yang sama selalu mendapat warna yang sama. */
export function cursorColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return CURSOR_COLORS[hash % CURSOR_COLORS.length] as string;
}
