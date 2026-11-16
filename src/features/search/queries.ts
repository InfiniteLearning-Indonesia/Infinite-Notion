import { keepPreviousData, queryOptions } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { toApiError } from "@/lib/api/errors";
import type { ServerResult } from "./local-search";

/** Panjang kueri terbesar yang diterima server. */
export const SEARCH_QUERY_MAX_LENGTH = 200;

/** Pencarian di server (judul dan isi). Dipakai dengan kueri yang sudah di-debounce. */
export const searchQueryOptions = (query: string) =>
  queryOptions({
    queryKey: ["search", query] as const,
    queryFn: async ({ signal }): Promise<ServerResult[]> => {
      const { data, error, response } = await api.GET("/api/search", {
        params: { query: { q: query } },
        signal,
      });
      if (!data) throw toApiError(response, error);
      return data.results;
    },
    enabled: query.length > 0,
    // Hasil kueri sebelumnya tetap tampil selagi yang baru dimuat, supaya daftar tidak berkedip.
    placeholderData: keepPreviousData,
    staleTime: 15_000,
    retry: false,
  });
