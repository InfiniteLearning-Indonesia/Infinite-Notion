import { useSyncExternalStore } from "react";
import { create } from "zustand";

/**
 * Kunci localStorage untuk tema. Nilainya string polos ("light" | "dark" | "system")
 * karena skrip kecil di index.html membacanya sebelum React dimuat, supaya tidak ada
 * kedipan tema. Jika kunci atau format ini diubah, ubah juga skrip di index.html.
 */
export const THEME_STORAGE_KEY = "infinite-notion:theme";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export type ResolvedTheme = "light" | "dark";

/** Nilai tak dikenal (atau belum pernah diatur) dianggap "system". */
export function parseTheme(value: unknown): Theme {
  return THEMES.find((theme) => theme === value) ?? "system";
}

export function resolveTheme(theme: Theme, systemPrefersDark: boolean): ResolvedTheme {
  if (theme === "system") return systemPrefersDark ? "dark" : "light";
  return theme;
}

function systemPrefersDark(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches
  );
}

function readStoredTheme(): Theme {
  try {
    return parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    // localStorage bisa tidak tersedia (mode privat tertentu); tema tetap jalan tanpa tersimpan.
    return "system";
  }
}

/** Memasang atau melepas kelas `dark` di <html> sesuai tema. */
export function applyTheme(theme: Theme): void {
  const resolved = resolveTheme(theme, systemPrefersDark());
  document.documentElement.classList.toggle("dark", resolved === "dark");
}

type ThemeState = {
  theme: Theme;
  setTheme: (theme: Theme) => void;
};

export const useThemeStore = create<ThemeState>((set) => ({
  theme: readStoredTheme(),
  setTheme: (theme) => {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Lihat readStoredTheme.
    }
    applyTheme(theme);
    set({ theme });
  },
}));

/** Mengikuti perubahan tema sistem selama pilihan user adalah "system". */
export function watchSystemTheme(): () => void {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onChange = () => {
    if (useThemeStore.getState().theme === "system") applyTheme("system");
  };
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

function subscribeToDarkClass(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/**
 * Apakah tema gelap sedang terpasang, apa pun sumbernya (pilihan user atau tema sistem).
 * Untuk komponen pihak ketiga yang butuh tahu temanya; komponen sendiri cukup memakai token.
 */
export function useIsDark(): boolean {
  return useSyncExternalStore(subscribeToDarkClass, () =>
    document.documentElement.classList.contains("dark"),
  );
}
