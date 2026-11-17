import { pageStrings } from "./strings";

/** Panjang maksimum `coverUrl`; harus sama dengan `CoverUrlSchema` di backend. */
export const COVER_URL_MAX_LENGTH = 2000;
/** Batas waktu memuat gambar dari tautan sebelum dianggap gagal. */
export const COVER_LINK_TIMEOUT_MS = 10_000;

export type CoverLinkResult = { ok: true; url: string } | { ok: false; error: string };

/**
 * Memeriksa tautan cover yang ditempel user. Hanya `https:`: backend juga menerima `http:`,
 * tetapi gambar http di halaman https diblokir browser (mixed content).
 */
export function parseCoverLink(input: string): CoverLinkResult {
  const trimmed = input.trim();
  if (!trimmed) return { ok: false, error: pageStrings.errors.coverLinkEmpty };
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: pageStrings.errors.coverLinkInvalid };
  }
  if (url.protocol !== "https:") return { ok: false, error: pageStrings.errors.coverLinkNotHttps };
  if (url.href.length > COVER_URL_MAX_LENGTH) {
    return { ok: false, error: pageStrings.errors.coverLinkTooLong };
  }
  return { ok: true, url: url.href };
}

/**
 * Memuat gambar dari tautan untuk memastikan memang gambar yang bisa ditampilkan, sebelum
 * dipasang sebagai cover. Tanpa Referer, supaya situs itu tidak tahu halaman mana yang memakainya.
 */
export function loadImage(url: string, timeoutMs = COVER_LINK_TIMEOUT_MS): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.referrerPolicy = "no-referrer";
    const timer = setTimeout(() => finish(false), timeoutMs);
    function finish(ok: boolean) {
      clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      if (ok) resolve();
      else reject(new Error("cover link failed"));
    }
    image.onload = () => finish(image.naturalWidth > 0);
    image.onerror = () => finish(false);
    image.src = url;
  });
}
