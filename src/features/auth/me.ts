import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { clearLocalDocuments } from "@/features/editor/constants";
import { ACCOUNT_NOT_ALLOWED, api } from "@/lib/api/client";
import { toApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

/** User yang sedang masuk, workspace-nya, dan role-nya. */
export type Me = components["schemas"]["Me"];

export const meQueryKey = ["me"] as const;

let accessRevoked = false;

/**
 * Benar sekali setelah `/api/me` menjawab bahwa akun ini tidak lagi ada di daftar akun;
 * dipakai guard route untuk menampilkan alasannya di halaman masuk.
 */
export function consumeAccessRevoked(): boolean {
  const value = accessRevoked;
  accessRevoked = false;
  return value;
}

/** `null` berarti belum masuk. Error selain 401/403 akses (server mati, 500) dilempar. */
export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: async (): Promise<Me | null> => {
    const { data, error, response } = await api.GET("/api/me");
    if (response.status === 401) return null;
    if (response.status === 403 && error?.error.code === ACCOUNT_NOT_ALLOWED) {
      // Sesinya sudah dihapus server; isi halaman yang tersimpan di perangkat ikut dibuang.
      accessRevoked = true;
      await clearLocalDocuments();
      return null;
    }
    if (!data) throw toApiError(response, error);
    return data;
  },
  staleTime: 5 * 60_000,
  retry: false,
});

/**
 * Dipakai guard route. Jika sudah tahu user sedang masuk, jawab dari cache tanpa menunggu
 * jaringan; jika belum tahu atau terakhir kali "belum masuk", tanyakan ulang ke server.
 */
export async function loadMe(queryClient: QueryClient): Promise<Me | null> {
  const cached = queryClient.getQueryData(meQueryOptions.queryKey);
  if (cached) return cached;
  return queryClient.fetchQuery({ ...meQueryOptions, staleTime: 0 });
}
