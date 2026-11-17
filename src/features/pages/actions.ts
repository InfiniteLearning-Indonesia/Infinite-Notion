import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { v7 as uuidv7 } from "uuid";
import { api } from "@/lib/api/client";
import { ApiError, toApiError } from "@/lib/api/errors";
import {
  getFavorites,
  getPage,
  getPages,
  patchPage,
  removePages,
  setFavorites,
  setPages,
  setTrash,
  upsertPages,
} from "./cache";
import { positionAtEnd, positionAtIndex, positionBetween } from "./position";
import { favoritesQueryKey, pagesQueryKey, trashQueryKey } from "./queries";
import { pageStrings } from "./strings";
import { buildTree, comparePages, subtreeIds } from "./tree";
import type { Favorite, Page } from "./types";

// Aksi metadata halaman. Semuanya optimistic: cache diubah lebih dulu sehingga tampilan
// langsung berubah, lalu permintaan dikirim. Jika gagal, perubahan itu saja yang dibatalkan
// (bukan seluruh cache) dan user diberi tahu lewat toast.

/** Jeda setelah ketikan terakhir sebelum judul dikirim ke server. */
export const TITLE_DEBOUNCE_MS = 400;
export const TITLE_MAX_LENGTH = 500;

/**
 * Penghitung perubahan lokal per halaman. Sebuah permintaan mencatat nilainya saat dikirim;
 * jika saat jawaban datang nilainya sudah berbeda, berarti ada perubahan lokal yang lebih
 * baru, dan jawaban itu tidak boleh menimpanya.
 */
const localVersions = new Map<string, number>();
/** Ujung antrean permintaan per halaman. */
const tails = new Map<string, Promise<unknown>>();
const titleTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** Judul terakhir yang diketahui tersimpan di server, untuk dikembalikan jika simpan gagal. */
const titleBaselines = new Map<string, string>();
let freshPageId: string | null = null;

let pendingCount = 0;
let refetchOwed = false;

function touch(id: string): number {
  const version = (localVersions.get(id) ?? 0) + 1;
  localVersions.set(id, version);
  return version;
}

/**
 * Dipanggil sebelum perubahan optimistic. Pengambilan daftar halaman yang sedang berjalan
 * dibatalkan, karena jawabannya dibuat sebelum perubahan ini dan akan menimpanya; daftar
 * diambil ulang setelah semua aksi selesai (`end`).
 */
function begin(queryClient: QueryClient): void {
  if (queryClient.isFetching({ queryKey: pagesQueryKey }) > 0) {
    refetchOwed = true;
    void queryClient.cancelQueries({ queryKey: pagesQueryKey });
  }
  pendingCount += 1;
}

function end(queryClient: QueryClient): void {
  pendingCount = Math.max(0, pendingCount - 1);
  if (pendingCount === 0 && refetchOwed) {
    refetchOwed = false;
    void queryClient.invalidateQueries({ queryKey: pagesQueryKey });
  }
}

/**
 * Menjalankan permintaan untuk satu halaman secara berurutan, supaya misalnya ubah nama
 * tidak sampai ke server sebelum halaman itu selesai dibuat. `waitFor` menambahkan halaman
 * lain yang harus selesai dulu (induk yang baru dibuat).
 */
function enqueue<T>(
  id: string,
  task: () => Promise<T>,
  waitFor: readonly (string | null)[] = [],
): Promise<T> {
  const before = [id, ...waitFor]
    .map((key) => (key === null ? undefined : tails.get(key)))
    .filter((tail) => tail !== undefined);
  const run = Promise.allSettled(before).then(task);
  const tail = run.then(
    () => {},
    () => {},
  );
  tails.set(id, tail);
  void tail.then(() => {
    if (tails.get(id) === tail) tails.delete(id);
  });
  return run;
}

type Attempt<T> = { data: T; error?: undefined } | { data?: undefined; error: ApiError };

/** Menjalankan satu panggilan API dan menyamakan semua bentuk kegagalan menjadi ApiError. */
async function attempt<T>(
  call: () => Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<Attempt<T>> {
  try {
    const { data, error, response } = await call();
    if (response.ok) return { data: data as T };
    return { error: toApiError(response, error) };
  } catch {
    return { error: new ApiError(0, "NETWORK", pageStrings.errors.network) };
  }
}

/** Pesan untuk toast: kegagalan jaringan disebut apa adanya, sisanya memakai pesan aksi. */
function failureMessage(error: ApiError, fallback: string): string {
  if (error.code === "NETWORK") return pageStrings.errors.network;
  if (error.code === "PAGE_IN_TRASH") return pageStrings.errors.inTrash;
  return fallback;
}

/**
 * Menerapkan jawaban server atas permintaan milik tab ini. Jika tidak ada perubahan lokal
 * yang lebih baru, versi server dipakai seutuhnya. Jika ada, isi lokal dipertahankan dan
 * hanya cap waktunya yang diambil, supaya perbandingan `updatedAt` berikutnya memakai jam
 * server.
 */
function settleOwn(queryClient: QueryClient, server: Page, versionAtSend: number): void {
  const unchanged = localVersions.get(server.id) === versionAtSend;
  setPages(queryClient, (pages) => {
    if (!pages.some((page) => page.id === server.id)) {
      return unchanged ? [...pages, server] : pages;
    }
    return pages.map((page) => {
      if (page.id !== server.id) return page;
      if (unchanged) return server;
      return { ...page, updatedAt: server.updatedAt, updatedBy: server.updatedBy };
    });
  });
}

function dropTitleTimer(queryClient: QueryClient, id: string): void {
  const timer = titleTimers.get(id);
  if (timer === undefined) return;
  clearTimeout(timer);
  titleTimers.delete(id);
  end(queryClient);
}

/** Benar sekali saja untuk halaman yang baru dibuat di tab ini; dipakai untuk fokus ke judul. */
export function consumeFreshPage(id: string): boolean {
  if (freshPageId !== id) return false;
  freshPageId = null;
  return true;
}

export type CreatePageInput = { parentId: string | null; userId: string };

/**
 * Membuat halaman kosong di ujung daftar. Halamannya langsung ada di cache, jadi pemanggil
 * bisa langsung menavigasi ke sana. `done` selesai dengan `false` jika server menolak.
 */
export function createPage(
  queryClient: QueryClient,
  input: CreatePageInput,
): { page: Page; done: Promise<boolean> } {
  begin(queryClient);
  const siblings = (getPages(queryClient) ?? [])
    .filter((page) => page.parentId === input.parentId)
    .sort(comparePages);
  const now = new Date().toISOString();
  const page: Page = {
    id: uuidv7(),
    parentId: input.parentId,
    title: "",
    icon: null,
    coverUrl: null,
    position: positionAtEnd(siblings),
    createdBy: input.userId,
    updatedBy: input.userId,
    createdAt: now,
    updatedAt: now,
  };
  setPages(queryClient, (pages) => [...pages, page]);
  const version = touch(page.id);
  freshPageId = page.id;

  const done = enqueue(page.id, async () => {
    const result = await attempt(() =>
      api.POST("/api/pages", {
        body: { id: page.id, parentId: page.parentId, title: "", position: page.position },
      }),
    );
    if (result.error) {
      touch(page.id);
      dropTitleTimer(queryClient, page.id);
      removePages(queryClient, [page.id]);
      toast.error(failureMessage(result.error, pageStrings.errors.create));
      return false;
    }
    settleOwn(queryClient, result.data, version);
    return true;
  }, [input.parentId]).finally(() => end(queryClient));

  return { page, done };
}

function sendTitle(queryClient: QueryClient, id: string): void {
  const timer = titleTimers.get(id);
  if (timer !== undefined) clearTimeout(timer);
  titleTimers.delete(id);

  void enqueue(id, async () => {
    const page = getPage(queryClient, id);
    const version = localVersions.get(id) ?? 0;
    if (!page) return;

    const result = await attempt(() =>
      api.PATCH("/api/pages/{id}", { params: { path: { id } }, body: { title: page.title } }),
    );
    const isLatest = localVersions.get(id) === version;
    if (result.error) {
      // Jika sudah ada ketikan yang lebih baru, pengirimannya nanti yang melapor.
      if (!isLatest) return;
      const baseline = titleBaselines.get(id);
      titleBaselines.delete(id);
      if (baseline !== undefined) patchPage(queryClient, id, { title: baseline });
      toast.error(failureMessage(result.error, pageStrings.errors.rename));
      return;
    }
    if (isLatest) titleBaselines.delete(id);
    else titleBaselines.set(id, result.data.title);
    settleOwn(queryClient, result.data, version);
  }).finally(() => end(queryClient));
}

/**
 * Mengubah judul. Cache langsung berubah di setiap panggilan; pengiriman ke server ditunda
 * sampai ketikan berhenti, kecuali `immediate` (dipakai saat input kehilangan fokus).
 */
export function renamePage(
  queryClient: QueryClient,
  id: string,
  title: string,
  options: { immediate?: boolean } = {},
): void {
  const page = getPage(queryClient, id);
  if (!page) return;
  const clean = title.replace(/\s*[\r\n]+\s*/g, " ").slice(0, TITLE_MAX_LENGTH);

  if (clean === page.title) {
    if (options.immediate && titleTimers.has(id)) sendTitle(queryClient, id);
    return;
  }

  // Satu "aksi tertunda" per rangkaian ketikan: dimulai di ketikan pertama, selesai saat
  // permintaannya selesai (lihat `sendTitle`) atau dibatalkan (`dropTitleTimer`).
  if (!titleTimers.has(id)) begin(queryClient);
  if (!titleBaselines.has(id)) titleBaselines.set(id, page.title);
  patchPage(queryClient, id, { title: clean });
  touch(id);

  const previous = titleTimers.get(id);
  if (previous !== undefined) clearTimeout(previous);
  if (options.immediate) {
    sendTitle(queryClient, id);
  } else {
    titleTimers.set(
      id,
      setTimeout(() => sendTitle(queryClient, id), TITLE_DEBOUNCE_MS),
    );
  }
}

export type PageMetaPatch = { icon?: string | null; coverUrl?: string | null };

/** Mengubah ikon atau cover. Sama seperti aksi lain: tampil dulu, dibatalkan jika server menolak. */
export function updatePageMeta(queryClient: QueryClient, id: string, patch: PageMetaPatch): void {
  const page = getPage(queryClient, id);
  if (!page) return;

  const next: PageMetaPatch = {};
  const previous: PageMetaPatch = {};
  if (patch.icon !== undefined && patch.icon !== page.icon) {
    next.icon = patch.icon;
    previous.icon = page.icon;
  }
  if (patch.coverUrl !== undefined && patch.coverUrl !== page.coverUrl) {
    next.coverUrl = patch.coverUrl;
    previous.coverUrl = page.coverUrl;
  }
  if (Object.keys(next).length === 0) return;

  begin(queryClient);
  patchPage(queryClient, id, next);
  const version = touch(id);

  void enqueue(id, async () => {
    const result = await attempt(() =>
      api.PATCH("/api/pages/{id}", { params: { path: { id } }, body: next }),
    );
    if (result.error) {
      if (localVersions.get(id) === version) patchPage(queryClient, id, previous);
      toast.error(failureMessage(result.error, pageStrings.errors.update));
      return;
    }
    settleOwn(queryClient, result.data, version);
  }).finally(() => end(queryClient));
}

/** Judul halaman hasil duplikat; harus sama dengan `duplicateTitle` di backend. */
export function duplicateTitle(title: string): string {
  const base = title.trim() || pageStrings.untitled;
  const suffix = pageStrings.duplicateSuffix;
  return `${base.slice(0, TITLE_MAX_LENGTH - suffix.length)}${suffix}`;
}

/**
 * Menduplikat halaman beserta isi dan halaman di dalamnya. Baris duplikatnya langsung muncul
 * tepat di bawah halaman asal; isi dan turunannya menyusul dari server, karena hanya server
 * yang bisa menyalin isi dokumen. `done` selesai dengan `false` jika server menolak.
 */
export function duplicatePage(
  queryClient: QueryClient,
  sourceId: string,
  userId: string,
): { page: Page; done: Promise<boolean> } | null {
  const pages = getPages(queryClient);
  const source = pages?.find((page) => page.id === sourceId);
  if (!pages || !source) return null;

  const siblings = pages.filter((page) => page.parentId === source.parentId).sort(comparePages);
  const next = siblings[siblings.findIndex((page) => page.id === sourceId) + 1];
  const now = new Date().toISOString();
  const page: Page = {
    ...source,
    id: uuidv7(),
    title: duplicateTitle(source.title),
    position: positionBetween(source.position, next?.position ?? null),
    createdBy: userId,
    updatedBy: userId,
    createdAt: now,
    updatedAt: now,
  };

  begin(queryClient);
  setPages(queryClient, (current) => [...current, page]);
  const version = touch(page.id);

  const done = enqueue(page.id, async () => {
    const result = await attempt(() =>
      api.POST("/api/pages/{id}/duplicate", {
        params: { path: { id: sourceId } },
        body: { id: page.id, position: page.position },
      }),
    );
    if (result.error) {
      touch(page.id);
      dropTitleTimer(queryClient, page.id);
      removePages(queryClient, [page.id]);
      toast.error(
        result.error.code === "PAGE_TREE_TOO_LARGE"
          ? pageStrings.errors.duplicateTooLarge
          : failureMessage(result.error, pageStrings.errors.duplicate),
      );
      return false;
    }
    const [root, ...descendants] = result.data.pages;
    if (root) settleOwn(queryClient, root, version);
    upsertPages(queryClient, descendants, { force: true });
    return true;
  }, [sourceId]).finally(() => end(queryClient));

  return { page, done };
}

export type MoveTarget = { parentId: string | null; position: string };

export function movePage(queryClient: QueryClient, id: string, target: MoveTarget): void {
  const page = getPage(queryClient, id);
  if (!page) return;
  begin(queryClient);
  const previous: MoveTarget = { parentId: page.parentId, position: page.position };
  patchPage(queryClient, id, target);
  const version = touch(id);

  void enqueue(id, async () => {
    const result = await attempt(() =>
      api.POST("/api/pages/{id}/move", { params: { path: { id } }, body: target }),
    );
    if (result.error) {
      if (localVersions.get(id) === version) patchPage(queryClient, id, previous);
      toast.error(
        result.error.code === "PAGE_MOVE_CYCLE"
          ? pageStrings.errors.moveCycle
          : failureMessage(result.error, pageStrings.errors.move),
      );
      return;
    }
    settleOwn(queryClient, result.data, version);
  }, [target.parentId]).finally(() => end(queryClient));
}

function addMissing(queryClient: QueryClient, pages: readonly Page[]): void {
  setPages(queryClient, (current) => {
    const present = new Set(current.map((page) => page.id));
    const missing = pages.filter((page) => !present.has(page.id));
    return missing.length > 0 ? [...current, ...missing] : current;
  });
}

/**
 * Memindahkan halaman dan seluruh turunannya ke sampah. Mengembalikan ID semua halaman yang
 * ikut hilang dari tampilan, supaya pemanggil bisa pindah jika salah satunya sedang dibuka.
 */
export function trashPage(queryClient: QueryClient, id: string): string[] {
  const pages = getPages(queryClient);
  if (!pages) return [];
  const tree = buildTree(pages);
  if (!tree.byId.has(id)) return [];

  const ids = subtreeIds(tree, id);
  const gone = new Set(ids);
  const removed = pages.filter((page) => gone.has(page.id));

  begin(queryClient);
  for (const each of ids) {
    touch(each);
    dropTitleTimer(queryClient, each);
    titleBaselines.delete(each);
  }
  removePages(queryClient, ids);

  // Toast muncul seketika; "Urungkan" masuk antrean yang sama sehingga selalu dijalankan
  // setelah penghapusannya sampai di server.
  const toastId = toast(pageStrings.movedToTrash, {
    action: {
      label: pageStrings.undo,
      onClick: () => restorePage(queryClient, id, removed),
    },
  });

  void enqueue(id, async () => {
    const result = await attempt(() => api.DELETE("/api/pages/{id}", { params: { path: { id } } }));
    if (result.error) {
      toast.dismiss(toastId);
      addMissing(queryClient, removed);
      toast.error(failureMessage(result.error, pageStrings.errors.delete));
      return;
    }
    removePages(queryClient, result.data.ids);
    void queryClient.invalidateQueries({ queryKey: trashQueryKey });
  }).finally(() => end(queryClient));

  return ids;
}

/**
 * Memulihkan satu batch dari sampah. `optimistic` berisi halaman yang sudah diketahui akan
 * kembali (dipakai tombol "Urungkan"), supaya langsung tampil tanpa menunggu server.
 */
export function restorePage(
  queryClient: QueryClient,
  id: string,
  optimistic: readonly Page[] = [],
): void {
  begin(queryClient);
  addMissing(queryClient, optimistic);
  setTrash(queryClient, (trash) => trash.filter((page) => page.id !== id));

  void enqueue(id, async () => {
    const result = await attempt(() =>
      api.POST("/api/pages/{id}/restore", { params: { path: { id } } }),
    );
    if (result.error) {
      removePages(
        queryClient,
        optimistic.map((page) => page.id),
      );
      void queryClient.invalidateQueries({ queryKey: trashQueryKey });
      toast.error(failureMessage(result.error, pageStrings.errors.restore));
      return;
    }
    upsertPages(queryClient, result.data.pages, { force: true });
    void queryClient.invalidateQueries({ queryKey: trashQueryKey });
    void queryClient.invalidateQueries({ queryKey: favoritesQueryKey });
  }).finally(() => end(queryClient));
}

export function deletePagePermanently(queryClient: QueryClient, id: string): void {
  setTrash(queryClient, (trash) => trash.filter((page) => page.id !== id));
  void enqueue(id, async () => {
    const result = await attempt(() =>
      api.DELETE("/api/pages/{id}/permanent", { params: { path: { id } } }),
    );
    if (result.error) {
      void queryClient.invalidateQueries({ queryKey: trashQueryKey });
      toast.error(failureMessage(result.error, pageStrings.errors.deletePermanently));
    }
  });
}

const compareFavorites = (a: Favorite, b: Favorite) =>
  a.position < b.position ? -1 : a.position > b.position ? 1 : a.pageId < b.pageId ? -1 : 1;

export function sortFavorites(favorites: readonly Favorite[]): Favorite[] {
  return [...favorites].sort(compareFavorites);
}

export function setFavorite(queryClient: QueryClient, pageId: string, favorite: boolean): void {
  const current = getFavorites(queryClient) ?? [];
  const existing = current.find((item) => item.pageId === pageId);
  const without = (list: Favorite[]) => list.filter((item) => item.pageId !== pageId);

  if (favorite) {
    if (existing) return;
    const added: Favorite = { pageId, position: positionAtEnd(sortFavorites(current)) };
    setFavorites(queryClient, (list) => [...without(list), added]);
    void enqueue(pageId, async () => {
      const result = await attempt(() =>
        api.PUT("/api/pages/{id}/favorite", {
          params: { path: { id: pageId } },
          body: { position: added.position },
        }),
      );
      if (!result.error) return;
      setFavorites(queryClient, without);
      toast.error(failureMessage(result.error, pageStrings.errors.favorite));
    });
    return;
  }

  if (!existing) return;
  setFavorites(queryClient, without);
  void enqueue(pageId, async () => {
    const result = await attempt(() =>
      api.DELETE("/api/pages/{id}/favorite", { params: { path: { id: pageId } } }),
    );
    if (!result.error) return;
    setFavorites(queryClient, (list) => [...without(list), existing]);
    toast.error(failureMessage(result.error, pageStrings.errors.favorite));
  });
}

/**
 * Memindah favorit tepat sebelum favorit `beforeId` (`null` = paling akhir). Urutan langsung
 * berubah; jika server menolak, posisi lamanya dikembalikan, kecuali sudah dipindah lagi sejak
 * itu.
 */
export function reorderFavorite(
  queryClient: QueryClient,
  pageId: string,
  beforeId: string | null,
): void {
  const sorted = sortFavorites(getFavorites(queryClient) ?? []);
  const existing = sorted.find((item) => item.pageId === pageId);
  if (!existing || beforeId === pageId) return;
  const others = sorted.filter((item) => item.pageId !== pageId);
  const found = beforeId === null ? -1 : others.findIndex((item) => item.pageId === beforeId);
  // Favorit tujuan sudah tidak ada (dihapus di tab lain): taruh paling akhir.
  const to = found < 0 ? others.length : found;
  if (to === sorted.indexOf(existing)) return;
  const position = positionAtIndex(others, to);

  const replace = (from: string, to: string) => (list: Favorite[]) =>
    list.map((item) =>
      item.pageId === pageId && item.position === from ? { ...item, position: to } : item,
    );
  setFavorites(queryClient, replace(existing.position, position));

  void enqueue(pageId, async () => {
    const result = await attempt(() =>
      api.PUT("/api/pages/{id}/favorite", {
        params: { path: { id: pageId } },
        body: { position },
      }),
    );
    if (!result.error) return;
    setFavorites(queryClient, replace(position, existing.position));
    toast.error(failureMessage(result.error, pageStrings.errors.favorite));
  });
}

/** Menunggu semua permintaan yang sedang antre selesai. Hanya untuk test. */
export async function flushPageActions(): Promise<void> {
  while (tails.size > 0) await Promise.allSettled([...tails.values()]);
}

/** Mengosongkan semua state modul. Hanya untuk test. */
export function resetPageActions(): void {
  for (const timer of titleTimers.values()) clearTimeout(timer);
  titleTimers.clear();
  titleBaselines.clear();
  localVersions.clear();
  tails.clear();
  freshPageId = null;
  pendingCount = 0;
  refetchOwed = false;
}
