/**
 * Menyaring tujuan setelah login. Hanya path di dalam aplikasi ini yang diterima,
 * supaya parameter `redirect` tidak bisa dipakai mengirim user ke situs lain.
 */
export function safeRedirectPath(value: unknown): string {
  if (typeof value !== "string") return "/";
  // Harus path absolut; "//situs.lain" dan "/\situs.lain" dibaca browser sebagai host lain.
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return "/";
  if (value === "/login" || value.startsWith("/login?") || value.startsWith("/login/")) return "/";
  return value;
}
