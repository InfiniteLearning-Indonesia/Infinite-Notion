import { create } from "zustand";

type OverlayState = {
  searchOpen: boolean;
  shortcutsOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
};

/** Elemen yang sedang difokus saat sebuah dialog dibuka; fokus dikembalikan ke sana saat ditutup. */
let focusBeforeOverlay: HTMLElement | null = null;

function rememberFocus(): void {
  const active = typeof document === "undefined" ? null : document.activeElement;
  focusBeforeOverlay = active instanceof HTMLElement && active !== document.body ? active : null;
}

/**
 * Untuk prop `finalFocus` dialog: elemen yang difokus sebelum dialog dibuka, jika masih ada
 * di halaman (isi editor, tombol di sidebar). `true` berarti pakai perilaku bawaan.
 */
export function overlayReturnFocus(): HTMLElement | true {
  const target = focusBeforeOverlay;
  focusBeforeOverlay = null;
  return target?.isConnected ? target : true;
}

/**
 * Dialog tingkat aplikasi yang bisa dibuka dari banyak tempat (tombol sidebar, menu akun,
 * shortcut keyboard). Hanya satu yang terbuka pada satu waktu.
 */
export const useOverlayStore = create<OverlayState>((set, get) => ({
  searchOpen: false,
  shortcutsOpen: false,
  setSearchOpen: (open) => {
    if (open && !get().searchOpen && !get().shortcutsOpen) rememberFocus();
    set({ searchOpen: open, ...(open ? { shortcutsOpen: false } : {}) });
  },
  setShortcutsOpen: (open) => {
    if (open && !get().searchOpen && !get().shortcutsOpen) rememberFocus();
    set({ shortcutsOpen: open, ...(open ? { searchOpen: false } : {}) });
  },
}));
