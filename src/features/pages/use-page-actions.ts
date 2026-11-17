import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useMemo } from "react";
import { meQueryOptions } from "@/features/auth/me";
import {
  createPage,
  deletePagePermanently,
  duplicatePage,
  type MoveTarget,
  movePage,
  renamePage,
  reorderFavorite,
  restorePage,
  setFavorite,
  trashPage,
  updatePageMeta,
} from "./actions";
import { getPage } from "./cache";
import { useTreeStore } from "./tree-store";

/** ID halaman dari alamat `/p/<id>`, atau `null` jika bukan alamat halaman. */
export function pageIdFromPath(pathname: string): string | null {
  const match = /^\/p\/([^/]+)/.exec(pathname);
  return match?.[1] ? decodeURIComponent(match[1]) : null;
}

/**
 * Aksi halaman yang sudah tersambung ke cache dan navigasi. Objeknya stabil antar-render,
 * jadi aman diteruskan ke baris sidebar yang di-memo.
 */
export function usePageActions() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMemo(() => {
    const open = (pageId: string) => router.navigate({ to: "/p/$pageId", params: { pageId } });
    const openParentOrHome = (parentId: string | null) =>
      parentId ? open(parentId) : router.navigate({ to: "/" });
    const openPageId = () => pageIdFromPath(router.state.location.pathname);

    return {
      /** Membuat halaman dan langsung membukanya, tanpa menunggu server. */
      create(parentId: string | null) {
        const me = queryClient.getQueryData(meQueryOptions.queryKey);
        if (!me) return;
        if (parentId) useTreeStore.getState().expand(parentId);
        const { page, done } = createPage(queryClient, { parentId, userId: me.user.id });
        void open(page.id);
        void done.then((created) => {
          // Server menolak: halaman sudah dicabut dari cache, jadi jangan tinggal di sana.
          if (!created && openPageId() === page.id) void openParentOrHome(parentId);
        });
      },

      rename(id: string, title: string, options?: { immediate?: boolean }) {
        renamePage(queryClient, id, title, options);
      },

      move(id: string, target: MoveTarget) {
        movePage(queryClient, id, target);
      },

      setIcon(id: string, icon: string | null) {
        updatePageMeta(queryClient, id, { icon });
      },

      setCover(id: string, coverUrl: string | null) {
        updatePageMeta(queryClient, id, { coverUrl });
      },

      /** Menduplikat halaman beserta isi dan halaman di dalamnya; barisnya langsung muncul. */
      duplicate(id: string) {
        const me = queryClient.getQueryData(meQueryOptions.queryKey);
        if (!me) return;
        duplicatePage(queryClient, id, me.user.id);
      },

      /** Memindahkan ke sampah; jika halaman yang sedang dibuka ikut terhapus, pindah ke induknya. */
      trash(id: string) {
        const parentId = getPage(queryClient, id)?.parentId ?? null;
        const removed = trashPage(queryClient, id);
        const current = openPageId();
        if (current && removed.includes(current)) void openParentOrHome(parentId);
      },

      restore(id: string) {
        restorePage(queryClient, id);
      },

      deletePermanently(id: string) {
        deletePagePermanently(queryClient, id);
      },

      setFavorite(id: string, favorite: boolean) {
        setFavorite(queryClient, id, favorite);
      },

      /** Memindah favorit tepat sebelum favorit `beforeId` (`null` = paling akhir). */
      reorderFavorite(id: string, beforeId: string | null) {
        reorderFavorite(queryClient, id, beforeId);
      },
    };
  }, [queryClient, router]);
}

export type PageActions = ReturnType<typeof usePageActions>;
