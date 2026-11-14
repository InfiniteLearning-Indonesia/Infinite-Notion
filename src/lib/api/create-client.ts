import createClient from "openapi-fetch";
import type { paths } from "./schema";

/**
 * Client API bertipe dari spec OpenAPI backend.
 * `credentials: "include"` wajib supaya cookie sesi ikut terkirim ke host API.
 */
export function createApiClient(baseUrl: string, fetchImpl?: typeof fetch) {
  return createClient<paths>({
    baseUrl,
    credentials: "include",
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;
