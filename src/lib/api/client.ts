import { env } from "@/lib/env";
import { clientId } from "./client-id";
import { createApiClient } from "./create-client";

/** Client API bersama untuk seluruh aplikasi. */
export const api = createApiClient(env.apiUrl);

let unauthorizedHandler: (() => void) | undefined;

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
  onResponse({ request, response }) {
    // 401 dari /api/me adalah cara normal mengetahui "belum masuk"; guard route yang menanganinya.
    // Link view (/api/share/...) dipakai orang tanpa akun: 401 di sana berarti "masukkan
    // password", bukan sesi habis.
    const path = new URL(request.url).pathname;
    const isSessionProbe = path === "/api/me";
    const isShareLink = path.startsWith("/api/share/");
    if (response.status === 401 && !isSessionProbe && !isShareLink) unauthorizedHandler?.();
    return undefined;
  },
});
