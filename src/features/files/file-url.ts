import { env } from "@/lib/env";

const UPLOADED_FILE_PATH =
  /^\/api\/files\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Benar jika `url` menunjuk berkas yang diunggah ke aplikasi ini (alamat relatif). */
export function isUploadedFileUrl(url: string): boolean {
  return UPLOADED_FILE_PATH.test(url);
}

/**
 * Alamat yang bisa dimuat browser untuk sebuah berkas.
 *
 * Berkas unggahan disimpan di dokumen dan di `coverUrl` sebagai alamat relatif
 * (`/api/files/<id>`), supaya isinya tidak terikat pada domain API. Di sini alamat itu diberi
 * host API yang sedang dipakai. URL lain (gambar dari situs luar) dikembalikan apa adanya.
 */
export function resolveFileUrl(url: string, apiUrl: string = env.apiUrl): string {
  return isUploadedFileUrl(url) ? `${apiUrl}${url}` : url;
}

/**
 * Alamat berkas untuk tampilan link view: berkas unggahan dibuka lewat jalur link
 * (`/api/share/<token>/files/<id>`), yang memakai cookie akses link, bukan sesi.
 */
export function resolveSharedFileUrl(
  url: string,
  shareToken: string,
  apiUrl: string = env.apiUrl,
): string {
  if (!isUploadedFileUrl(url)) return url;
  const fileId = url.slice("/api/files/".length);
  return `${apiUrl}/api/share/${encodeURIComponent(shareToken)}/files/${fileId}`;
}
