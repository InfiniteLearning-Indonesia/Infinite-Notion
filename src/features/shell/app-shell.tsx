import { Outlet } from "@tanstack/react-router";
import { type CSSProperties, useEffect, useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Me } from "@/features/auth/me";
import { usePageEvents } from "@/features/pages/events";
import { cn } from "@/lib/utils";
import { Sidebar } from "./sidebar";
import { useSidebarStore } from "./sidebar-store";
import { Topbar } from "./topbar";

/** Ctrl+\ (atau Cmd+\ di macOS) membuka-tutup sidebar. */
function useSidebarShortcut() {
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "\\" || !(event.ctrlKey || event.metaKey) || event.altKey) return;
      event.preventDefault();
      useSidebarStore.getState().toggle();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}

/** Kerangka semua halaman setelah login: sidebar di kiri, topbar dan konten di kanan. */
export function AppShell({ me }: { me: Me }) {
  const width = useSidebarStore((state) => state.width);
  const collapsed = useSidebarStore((state) => state.collapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const shellRef = useRef<HTMLDivElement>(null);
  useSidebarShortcut();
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
          <Topbar workspaceName={me.workspace.name} />
          <main className="flex-1">
            <Outlet />
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
