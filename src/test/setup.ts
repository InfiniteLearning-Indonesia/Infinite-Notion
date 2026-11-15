import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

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
