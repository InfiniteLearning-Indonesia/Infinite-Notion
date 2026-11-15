export const authStrings = {
  loginTitle: "Masuk ke Infinite Notion",
  loginSubtitle: "Pakai akun Google kamu untuk melanjutkan.",
  loginWithGoogle: "Masuk dengan Google",
  loginPending: "Membuka Google…",
  errors: {
    email_not_allowed: "Akun Google ini tidak diizinkan masuk ke Infinite Notion.",
    email_not_verified: "Email akun Google ini belum terverifikasi.",
    access_denied: "Login dibatalkan. Coba lagi kalau kamu ingin masuk.",
    unreachable: "Tidak bisa terhubung ke server. Periksa koneksimu lalu coba lagi.",
    fallback: "Login gagal. Coba lagi.",
  },
} as const;

export type LoginErrorCode = keyof typeof authStrings.errors;

/** Menerjemahkan `?error=<kode>` dari Better Auth menjadi pesan untuk user. */
export function loginErrorMessage(code: string | undefined): string | undefined {
  if (!code) return undefined;
  const known = authStrings.errors as Record<string, string>;
  return known[code] ?? authStrings.errors.fallback;
}
