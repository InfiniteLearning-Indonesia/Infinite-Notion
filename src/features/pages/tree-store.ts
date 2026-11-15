import { create } from "zustand";
import { persist } from "zustand/middleware";

type TreeState = {
  /** ID halaman yang daftar anaknya sedang terbuka di sidebar. */
  expanded: Record<string, true>;
  toggle: (id: string) => void;
  expand: (ids: string | readonly string[]) => void;
  collapse: (id: string) => void;
};

/** Halaman mana yang terbuka di sidebar; tersimpan di perangkat ini. */
export const useTreeStore = create<TreeState>()(
  persist(
    (set) => ({
      expanded: {},
      toggle: (id) =>
        set((state) => {
          const { [id]: wasOpen, ...rest } = state.expanded;
          return { expanded: wasOpen ? rest : { ...rest, [id]: true } };
        }),
      expand: (ids) =>
        set((state) => {
          const list = typeof ids === "string" ? [ids] : ids;
          if (list.every((id) => state.expanded[id])) return state;
          const expanded = { ...state.expanded };
          for (const id of list) expanded[id] = true;
          return { expanded };
        }),
      collapse: (id) =>
        set((state) => {
          if (!state.expanded[id]) return state;
          const { [id]: _removed, ...rest } = state.expanded;
          return { expanded: rest };
        }),
    }),
    {
      name: "infinite-notion:tree",
      version: 1,
      partialize: (state) => ({ expanded: state.expanded }),
      // Nilai tersimpan bisa rusak; hanya entri bernilai `true` yang dipakai.
      merge: (persisted, current) => {
        const saved = (persisted as { expanded?: unknown } | undefined)?.expanded;
        const expanded: Record<string, true> = {};
        if (saved && typeof saved === "object") {
          for (const [id, open] of Object.entries(saved)) if (open === true) expanded[id] = true;
        }
        return { ...current, expanded };
      },
    },
  ),
);
