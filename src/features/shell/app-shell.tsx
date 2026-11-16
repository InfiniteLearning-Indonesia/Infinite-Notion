import { Outlet } from "@tanstack/react-router";
import { type CSSProperties, useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Me } from "@/features/auth/me";
import { usePageEvents } from "@/features/pages/events";
import { usePageActions } from "@/features/pages/use-page-actions";
import { SearchHost } from "@/features/search/search-host";
import { ShortcutsDialog } from "@/features/shortcuts/shortcuts-dialog";
import { useGlobalShortcuts } from "@/features/shortcuts/use-global-shortcuts";
import { cn } from "@/lib/utils";
import { useOverlayStore } from "./overlay-store";
import { Sidebar } from "./sidebar";
import { useSidebarStore } from "./sidebar-store";
import { Topbar } from "./topbar";

/** Kerangka semua halaman setelah login: sidebar di kiri, topbar dan konten di kanan. */
export function AppShell({ me }: { me: Me }) {
  const width = useSidebarStore((state) => state.width);
  const collapsed = useSidebarStore((state) => state.collapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const shellRef = useRef<HTMLDivElement>(null);
  const actions = usePageActions();
  // Shortcut global; daftar lengkapnya ada di `features/shortcuts/shortcuts.ts`.
  useGlobalShortcuts({
    search: () => {
      const overlay = useOverlayStore.getState();
      overlay.setSearchOpen(!overlay.searchOpen);
    },
    newPage: () => {
      const overlay = useOverlayStore.getState();
      overlay.setSearchOpen(false);
      overlay.setShortcutsOpen(false);
      actions.create(null);
    },
    toggleSidebar: () => useSidebarStore.getState().toggle(),
    showShortcuts: () => {
      const overlay = useOverlayStore.getState();
      overlay.setShortcutsOpen(!overlay.shortcutsOpen);
    },
  });
  // Perubahan halaman dari anggota lain masuk ke cache selama shell terpasang.
  usePageEvents();

  return (
    <TooltipProvider>
      <div
        ref={shellRef}
        className="min-h-dvh"
        style={{ "--sidebar-width": `${width}px` } as CSSProperties}
      >
        <Sidebar me={me} shellRef={shellRef} />

        {/* Di layar sempit sidebar menutupi konten; ketuk di luar untuk menutupnya. */}
        {collapsed ? null : (
          <button
            type="button"
            tabIndex={-1}
            aria-hidden="true"
            className="fixed inset-0 z-20 bg-black/30 md:hidden"
            onClick={() => setCollapsed(true)}
          />
        )}

        <div className={cn("flex min-h-dvh flex-col", !collapsed && "md:pl-(--sidebar-width)")}>
          <Topbar workspaceName={me.workspace.name} canShare={me.role === "owner"} />
          <main className="flex flex-1 flex-col">
            <Outlet />
          </main>
        </div>

        <SearchHost />
        <ShortcutsDialog />
      </div>
    </TooltipProvider>
  );
}
