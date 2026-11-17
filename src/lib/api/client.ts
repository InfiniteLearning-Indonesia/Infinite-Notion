import { env } from "@/lib/env";
import { clientId } from "./client-id";
import { createApiClient } from "./create-client";

/** Client API bersama untuk seluruh aplikasi. */
export const api = createApiClient(env.apiUrl);

let unauthorizedHandler: (() => void) | undefined;
let accessRevokedHandler: (() => void) | undefined;

/** Kode error saat akun sudah tidak ada di daftar akun workspace (Fase 4C). */
export const ACCOUNT_NOT_ALLOWED = "ACCOUNT_NOT_ALLOWED";

/**
 * Mendaftarkan apa yang terjadi saat akun dikeluarkan dari daftar akun di tengah pemakaian
 * (jawaban 403 `ACCOUNT_NOT_ALLOWED`). Dipasang sekali oleh main.tsx.
 */
export function setAccessRevokedHandler(handler: () => void): void {
  accessRevokedHandler = handler;
}

/** Untuk permintaan yang tidak lewat `api` (unggahan berkas) dan mendapat jawaban itu. */
export function notifyAccessRevoked(): void {
  accessRevokedHandler?.();
}

/**
 * Mendaftarkan apa yang terjadi saat API menjawab 401 di tengah pemakaian
 * (sesi kedaluwarsa atau logout dari tab lain). Dipasang sekali oleh main.tsx.
 */
export function setUnauthorizedHandler(handler: () => void): void {
  unauthorizedHandler = handler;
}

/** Untuk permintaan yang tidak lewat `api` (unggahan berkas) dan mendapat jawaban 401. */
export function notifyUnauthorized(): void {
  unauthorizedHandler?.();
}

api.use({
  onRequest({ request }) {
    // Server menyertakan ID ini pada event yang disiarkan (lihat client-id.ts).
    request.headers.set("X-Client-Id", clientId);
    return request;
  },
  async onResponse({ request, response }) {
    // 401 dari /api/me adalah cara normal mengetahui "belum masuk"; guard route yang menanganinya.
    // Link view (/api/share/...) dipakai orang tanpa akun: 401 di sana berarti "masukkan
    // password", bukan sesi habis.
    const path = new URL(request.url).pathname;
    const isSessionProbe = path === "/api/me";
    const isShareLink = path.startsWith("/api/share/");
    if (response.status === 401 && !isSessionProbe && !isShareLink) unauthorizedHandler?.();
    // Akses dicabut: /api/me menanganinya sendiri lewat guard route (lihat features/auth/me.ts).
    if (response.status === 403 && !isSessionProbe && !isShareLink) {
      const body = (await response
        .clone()
        .json()
        .catch(() => null)) as { error?: { code?: string } } | null;
      if (body?.error?.code === ACCOUNT_NOT_ALLOWED) accessRevokedHandler?.();
    }
    return undefined;
  },
});
