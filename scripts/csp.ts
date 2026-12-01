import { createHash } from "node:crypto";

/**
 * Content Security Policy untuk hasil build.
 *
 * Dipasang sebagai `<meta http-equiv>` oleh plugin di `vite.config.ts`, bukan sebagai header
 * di situs nginx, karena host API dan collab berasal dari env build (`VITE_API_URL`,
 * `VITE_COLLAB_URL`) sedangkan domain tidak boleh ditulis langsung. `frame-ancestors` tidak
 * berlaku lewat meta; penolakan iframe dikirim lewat header `X-Frame-Options` di situs nginx
 * frontend (`deploy/vps/nginx-notion-web.conf` di repo backend).
 *
 * Hanya dipasang di build: dev server Vite memakai script inline untuk HMR.
 */

export type CspSources = {
  /** Nilai `VITE_API_URL` (http/https). */
  apiUrl: string;
  /** Nilai `VITE_COLLAB_URL` (ws/wss). */
  collabUrl: string;
};

function originOf(raw: string | undefined, name: string, protocols: readonly string[]): string {
  if (!raw?.trim()) throw new Error(`CSP: ${name} belum diisi`);
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error(`CSP: ${name} bukan URL yang valid`);
  }
  if (!protocols.includes(url.protocol)) {
    throw new Error(`CSP: ${name} harus diawali ${protocols.join(" atau ")}//`);
  }
  return url.origin;
}

/** Hash `sha256-…` dari isi setiap `<script>` inline (tanpa `src`) di HTML. */
export function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const match of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    const body = match[1] ?? "";
    if (!body.trim()) continue;
    hashes.push(`'sha256-${createHash("sha256").update(body, "utf8").digest("base64")}'`);
  }
  return hashes;
}

export function buildCsp(sources: CspSources, scriptHashes: readonly string[]): string {
  const api = originOf(sources.apiUrl, "VITE_API_URL", ["http:", "https:"]);
  const collab = originOf(sources.collabUrl, "VITE_COLLAB_URL", ["ws:", "wss:"]);

  const directives: [string, ...string[]][] = [
    ["default-src", "'self'"],
    // Hanya script dari aplikasi sendiri, ditambah script tema di index.html (lewat hash).
    ["script-src", "'self'", ...scriptHashes],
    // sonner dan BlockNote/ProseMirror memasang gaya inline saat berjalan.
    ["style-src", "'self'", "'unsafe-inline'"],
    // Gambar: berkas unggahan lewat API, cover dan gambar dari situs lain (https), data/blob
    // untuk pratinjau tempel dan seret.
    ["img-src", "'self'", "data:", "blob:", api, "https:"],
    ["media-src", "'self'", "blob:", api, "https:"],
    ["font-src", "'self'", "data:"],
    ["connect-src", "'self'", api, collab],
    ["object-src", "'none'"],
    ["base-uri", "'self'"],
    ["form-action", "'self'"],
  ];
  return directives.map((parts) => [...new Set(parts)].join(" ")).join("; ");
}

/** Menyisipkan meta CSP tepat setelah `<meta charset>`, sebelum script inline mana pun. */
export function injectCsp(html: string, sources: CspSources): string {
  const charset = /<meta\s+charset=[^>]*>/i.exec(html);
  if (!charset) throw new Error("CSP: <meta charset> tidak ditemukan di index.html");
  const policy = buildCsp(sources, inlineScriptHashes(html));
  const meta = `\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`;
  const at = charset.index + charset[0].length;
  return `${html.slice(0, at)}${meta}${html.slice(at)}`;
}
