import { QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { meQueryKey } from "@/features/auth/me";
import { clearLocalDocuments } from "@/features/editor/constants";
import { applyTheme, useThemeStore, watchSystemTheme } from "@/features/theme/theme";
import { setAccessRevokedHandler, setUnauthorizedHandler } from "@/lib/api/client";
import { queryClient } from "@/lib/query";
import { routeTree } from "./routeTree.gen";
import "@/styles/globals.css";

const router = createRouter({
  routeTree,
  context: { queryClient },
  // Halaman dimuat saat link di-hover, jadi sudah siap ketika diklik.
  defaultPreload: "intent",
  // Kesegaran data diatur TanStack Query, bukan cache router.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultNotFoundComponent: NotFound,
  defaultErrorComponent: RouteError,
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

// Sesi habis di tengah pemakaian: lupakan user dan bawa ke halaman masuk.
/**
 * Akses akun ini sudah dicabut di sesi halaman ini. Sesudahnya request lain yang masih
 * berjalan mendapat 401 (sesinya sudah dihapus server); pengalihan 401 dibungkam supaya
 * tidak menimpa alasan "akses dicabut" di halaman masuk. Login lagi lewat Google selalu
 * memuat ulang halaman, jadi keadaan ini ikut hilang.
 */
let accessRevoked = false;

setUnauthorizedHandler(() => {
  if (accessRevoked) return;
  queryClient.setQueryData(meQueryKey, null);
  void router.navigate({ to: "/login" });
});

// Akun dikeluarkan dari daftar akun di tengah pemakaian: buang semua data di perangkat ini
// (cache dan salinan lokal dokumen), lalu tampilkan alasannya di halaman masuk.
setAccessRevokedHandler(() => {
  if (accessRevoked) return;
  accessRevoked = true;
  queryClient.clear();
  queryClient.setQueryData(meQueryKey, null);
  void clearLocalDocuments().finally(() => {
    void router.navigate({ to: "/login", search: { error: "access_revoked" } });
  });
});

// Skrip di index.html sudah memasang tema sebelum render pertama; ini menyamakannya
// dengan store dan mulai mengikuti perubahan tema sistem.
applyTheme(useThemeStore.getState().theme);
watchSystemTheme();

const root = document.getElementById("root");
if (!root) throw new Error("Elemen #root tidak ditemukan di index.html");

createRoot(root).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
