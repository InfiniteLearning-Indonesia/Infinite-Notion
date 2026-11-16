import { lazy, Suspense, useEffect, useRef } from "react";
import { useOverlayStore } from "@/features/shell/overlay-store";

const load = () => import("./search-dialog");
const SearchDialog = lazy(load);

/** Mulai mengunduh chunk palet pencarian, supaya sudah siap saat pertama dibuka. */
export function preloadSearch(): void {
  void load().catch(() => {
    // Gagal di sini tidak apa-apa; unduhannya dicoba lagi saat palet dibuka.
  });
}

/**
 * Tempat palet pencarian terpasang. Chunk-nya (termasuk cmdk) tidak ikut bundle awal: ia
 * diunduh saat browser sedang menganggur setelah shell tampil, dan komponennya baru
 * dipasang saat pertama kali dibuka.
 */
export function SearchHost() {
  const open = useOverlayStore((state) => state.searchOpen);
  const everOpened = useRef(false);
  if (open) everOpened.current = true;

  useEffect(() => {
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(preloadSearch, { timeout: 3000 });
      return () => window.cancelIdleCallback(handle);
    }
    const timer = setTimeout(preloadSearch, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (!everOpened.current) return null;
  return (
    <Suspense fallback={null}>
      <SearchDialog />
    </Suspense>
  );
}
