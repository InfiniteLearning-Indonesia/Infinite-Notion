import type { QueryClient } from "@tanstack/react-query";
import { favoritesQueryKey, pagesQueryKey, trashQueryKey } from "./queries";
import type { Favorite, Page, TrashedPage } from "./types";

// Operasi kecil atas cache TanStack Query. Dipakai aksi optimistic (actions.ts) dan
// penerapan event dari server (events.ts), supaya keduanya mengubah cache dengan cara sama.

export function getPages(queryClient: QueryClient): Page[] | undefined {
  return queryClient.getQueryData<Page[]>(pagesQueryKey);
}

export function getPage(queryClient: QueryClient, id: string): Page | undefined {
  return getPages(queryClient)?.find((page) => page.id === id);
}

/** Mengubah daftar halaman di cache. Tidak melakukan apa-apa jika daftarnya belum dimuat. */
export function setPages(queryClient: QueryClient, update: (pages: Page[]) => Page[]): void {
  queryClient.setQueryData<Page[]>(pagesQueryKey, (current) =>
    current ? update(current) : current,
  );
}

const isNewerOrSame = (incoming: Page, cached: Page) =>
  Date.parse(incoming.updatedAt) >= Date.parse(cached.updatedAt);

/**
 * Menaruh versi halaman dari server ke cache.
 * Tanpa `force`, versi yang lebih lama dari yang ada di cache diabaikan; inilah yang membuat
 * event yang datang dua kali atau terlambat aman diterapkan.
 */
export function upsertPages(
  queryClient: QueryClient,
  incoming: readonly Page[],
  options: { force?: boolean } = {},
): void {
  if (incoming.length === 0) return;
  setPages(queryClient, (pages) => {
    const next = [...pages];
    const indexById = new Map(next.map((page, index) => [page.id, index]));
    let changed = false;
    for (const page of incoming) {
      const index = indexById.get(page.id);
      if (index === undefined) {
        indexById.set(page.id, next.length);
        next.push(page);
        changed = true;
      } else if (options.force || isNewerOrSame(page, next[index] as Page)) {
        next[index] = page;
        changed = true;
      }
    }
    return changed ? next : pages;
  });
}

export function patchPage(queryClient: QueryClient, id: string, patch: Partial<Page>): void {
  setPages(queryClient, (pages) =>
    pages.some((page) => page.id === id)
      ? pages.map((page) => (page.id === id ? { ...page, ...patch } : page))
      : pages,
  );
}

export function removePages(queryClient: QueryClient, ids: readonly string[]): void {
  if (ids.length === 0) return;
  const gone = new Set(ids);
  setPages(queryClient, (pages) =>
    pages.some((page) => gone.has(page.id)) ? pages.filter((page) => !gone.has(page.id)) : pages,
  );
}

export function getFavorites(queryClient: QueryClient): Favorite[] | undefined {
  return queryClient.getQueryData<Favorite[]>(favoritesQueryKey);
}

export function setFavorites(
  queryClient: QueryClient,
  update: (favorites: Favorite[]) => Favorite[],
): void {
  queryClient.setQueryData<Favorite[]>(favoritesQueryKey, (current) =>
    current ? update(current) : current,
  );
}

export function setTrash(
  queryClient: QueryClient,
  update: (trash: TrashedPage[]) => TrashedPage[],
): void {
  queryClient.setQueryData<TrashedPage[]>(trashQueryKey, (current) =>
    current ? update(current) : current,
  );
}
