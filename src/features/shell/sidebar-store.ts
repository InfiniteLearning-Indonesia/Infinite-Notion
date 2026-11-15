import { create } from "zustand";
import { persist } from "zustand/middleware";

// Harus sama dengan --sidebar-width* di globals.css.
export const SIDEBAR_WIDTH_DEFAULT = 240;
export const SIDEBAR_WIDTH_MIN = 200;
export const SIDEBAR_WIDTH_MAX = 480;

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_WIDTH_DEFAULT;
  return Math.min(SIDEBAR_WIDTH_MAX, Math.max(SIDEBAR_WIDTH_MIN, Math.round(width)));
}

type SidebarState = {
  width: number;
  collapsed: boolean;
  setWidth: (width: number) => void;
  setCollapsed: (collapsed: boolean) => void;
  toggle: () => void;
};

function isNarrowScreen(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 767px)").matches
  );
}

/** Di layar sempit sidebar menutupi konten, jadi awalnya dilipat. */
const startsCollapsed = isNarrowScreen;

export const useSidebarStore = create<SidebarState>()(
  persist(
    (set) => ({
      width: SIDEBAR_WIDTH_DEFAULT,
      collapsed: startsCollapsed(),
      setWidth: (width) => set({ width: clampSidebarWidth(width) }),
      setCollapsed: (collapsed) => set({ collapsed }),
      toggle: () => set((state) => ({ collapsed: !state.collapsed })),
    }),
    {
      name: "infinite-notion:sidebar",
      version: 1,
      partialize: (state) => ({ width: state.width, collapsed: state.collapsed }),
      // Nilai tersimpan bisa rusak atau berasal dari versi lama; selalu dirapikan.
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as Partial<Pick<SidebarState, "width" | "collapsed">>;
        return {
          ...current,
          width: clampSidebarWidth(saved.width ?? current.width),
          collapsed: typeof saved.collapsed === "boolean" ? saved.collapsed : current.collapsed,
        };
      },
    },
  ),
);

/** Di layar sempit sidebar menutupi konten; setelah memilih tujuan, sidebar ditutup lagi. */
export function closeSidebarOnNarrowScreen(): void {
  if (isNarrowScreen()) useSidebarStore.getState().setCollapsed(true);
}
