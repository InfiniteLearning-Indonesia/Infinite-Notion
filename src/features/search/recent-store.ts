import { create } from "zustand";
import { persist } from "zustand/middleware";

export const RECENT_MAX = 12;

type RecentState = {
  /** ID halaman yang terakhir dibuka di perangkat ini, terbaru lebih dulu. */
  ids: string[];
  visit: (id: string) => void;
};

/** Halaman yang terakhir dibuka; ditampilkan di pencarian sebelum user mengetik. */
export const useRecentStore = create<RecentState>()(
  persist(
    (set) => ({
      ids: [],
      visit: (id) =>
        set((state) =>
          state.ids[0] === id
            ? state
            : { ids: [id, ...state.ids.filter((other) => other !== id)].slice(0, RECENT_MAX) },
        ),
    }),
    {
      name: "infinite-notion:recent",
      version: 1,
      partialize: (state) => ({ ids: state.ids }),
      // Nilai tersimpan bisa rusak; hanya daftar string yang dipakai.
      merge: (persisted, current) => {
        const saved = (persisted as { ids?: unknown } | undefined)?.ids;
        const ids = Array.isArray(saved)
          ? saved.filter((id): id is string => typeof id === "string").slice(0, RECENT_MAX)
          : [];
        return { ...current, ids };
      },
    },
  ),
);
