import { type QueryClient, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { toApiError } from "@/lib/api/errors";
import type { components } from "@/lib/api/schema";

/** User yang sedang masuk, workspace-nya, dan role-nya. */
export type Me = components["schemas"]["Me"];

export const meQueryKey = ["me"] as const;

/** `null` berarti belum masuk. Error selain 401 (server mati, 500) dilempar. */
export const meQueryOptions = queryOptions({
  queryKey: meQueryKey,
  queryFn: async (): Promise<Me | null> => {
    const { data, error, response } = await api.GET("/api/me");
    if (response.status === 401) return null;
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
