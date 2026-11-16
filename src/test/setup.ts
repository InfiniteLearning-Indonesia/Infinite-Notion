import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// Render pertama aplikasi (route dimuat lewat import dinamis, lalu di-transform) bisa lebih
// lama dari batas bawaan 1 detik saat banyak file test berjalan bersamaan.
configure({ asyncUtilTimeout: 5000 });

// jsdom tidak mengimplementasikan scrollTo, padahal router memanggilnya saat navigasi.
window.scrollTo = vi.fn();

// jsdom juga tidak punya matchMedia. Tiruannya selalu menjawab "tidak cocok": layar lebar,
// tema terang, dan gerak tidak dikurangi.
if (typeof window.matchMedia !== "function") {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}

afterEach(() => {
  cleanup();
});
