import { queryOptions, useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { toApiError } from "@/lib/api/errors";
import { buildTree, type PageTree } from "./tree";
import type { Favorite, Page, TrashedPage } from "./types";

export const pagesQueryKey = ["pages"] as const;
export const favoritesQueryKey = ["favorites"] as const;
export const trashQueryKey = ["trash"] as const;

/** Seluruh metadata halaman aktif, flat. Sidebar, breadcrumb, dan halaman membacanya dari sini. */
export const pagesQueryOptions = queryOptions({
  queryKey: pagesQueryKey,
  queryFn: async (): Promise<Page[]> => {
    const { data, error, response } = await api.GET("/api/pages");
    if (!data) throw toApiError(response, error);
    return data.pages;
  },
});

export const favoritesQueryOptions = queryOptions({
  queryKey: favoritesQueryKey,
  queryFn: async (): Promise<Favorite[]> => {
    const { data, error, response } = await api.GET("/api/favorites");
    if (!data) throw toApiError(response, error);
    return data.favorites;
  },
});

export const trashQueryOptions = queryOptions({
  queryKey: trashQueryKey,
  queryFn: async (): Promise<TrashedPage[]> => {
    const { data, error, response } = await api.GET("/api/trash");
    if (!data) throw toApiError(response, error);
    return data.pages;
  },
  // Sampah jarang dibuka; selalu ambil yang terbaru saat dibuka.
  staleTime: 0,
});

/**
 * Tree halaman. `select` hanya dijalankan ulang saat daftar halaman berubah, jadi semua
 * komponen yang memakai hook ini berbagi satu hasil susunan tree.
 */
export function usePageTree() {
  return useQuery({ ...pagesQueryOptions, select: buildTree });
}

export type { PageTree };
