import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { notifyAccessRevoked } from "@/lib/api/client";
import { clientId } from "@/lib/api/client-id";
import { env } from "@/lib/env";
import { removePages, upsertPages } from "./cache";
import { favoritesQueryKey, pagesQueryKey, trashQueryKey } from "./queries";
import type { PageEvent } from "./types";

/**
 * Menerapkan satu event dari server ke cache. Aman dipanggil berulang untuk event yang sama:
 * versi halaman yang lebih lama dari cache diabaikan (dibandingkan lewat `updatedAt`).
 *
 * Event yang berasal dari tab ini sendiri dilewati. Perubahannya sudah diterapkan secara
 * optimistic, dan menerapkannya lagi bisa menimpa ketikan yang lebih baru.
 */
export function applyPageEvent(
  queryClient: QueryClient,
  event: PageEvent,
  ownClientId: string,
): void {
  if (event.origin !== null && event.origin === ownClientId) return;

  switch (event.type) {
    case "page.created":
    case "page.updated":
    case "page.moved":
      upsertPages(queryClient, [event.page]);
      return;
    case "page.deleted":
      removePages(queryClient, event.ids);
      void queryClient.invalidateQueries({ queryKey: trashQueryKey });
      return;
    case "page.restored":
      upsertPages(queryClient, event.pages);
      void queryClient.invalidateQueries({ queryKey: trashQueryKey });
      // Halaman yang kembali bisa saja favorit user ini.
      void queryClient.invalidateQueries({ queryKey: favoritesQueryKey });
      return;
  }
}

function parseEvent(raw: unknown): PageEvent | null {
  if (typeof raw !== "string") return null;
  try {
    const value = JSON.parse(raw) as PageEvent;
    return typeof value?.type === "string" ? value : null;
  } catch {
    return null;
  }
}

/**
 * Berlangganan perubahan halaman dari anggota lain selama app shell terpasang.
 * `EventSource` menyambung ulang sendiri saat koneksi putus.
 */
export function usePageEvents(): void {
  const queryClient = useQueryClient();

  useEffect(() => {
    // Lingkungan tanpa EventSource (test unit) cukup mengandalkan fetch biasa.
    if (typeof EventSource === "undefined") return;

    const source = new EventSource(`${env.apiUrl}/api/events`, { withCredentials: true });

    source.onopen = () => {
      // Event yang terjadi sebelum koneksi terbuka, atau selama koneksi putus, tidak pernah
      // sampai. Daftar halaman diambil ulang setiap kali koneksi (kembali) terbuka.
      void queryClient.invalidateQueries({ queryKey: pagesQueryKey });
      void queryClient.invalidateQueries({ queryKey: favoritesQueryKey });
    };
    source.onmessage = (message) => {
      const event = parseEvent(message.data);
      if (event) applyPageEvent(queryClient, event, clientId);
    };
    // Akun ini dikeluarkan dari daftar akun: keluar dari aplikasi di tab ini juga.
    source.addEventListener("access-revoked", () => {
      source.close();
      notifyAccessRevoked();
    });

    return () => source.close();
  }, [queryClient]);
}
