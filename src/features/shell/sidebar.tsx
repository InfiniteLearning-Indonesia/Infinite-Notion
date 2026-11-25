import { Link } from "@tanstack/react-router";
import { Home, PanelLeftClose, Search } from "lucide-react";
import type { RefObject } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Me } from "@/features/auth/me";
import { TrashDialog } from "@/features/pages/trash-dialog";
import { preloadSearch } from "@/features/search/search-host";
import { searchStrings } from "@/features/search/strings";
import { comboKeys, GLOBAL_SHORTCUTS } from "@/features/shortcuts/shortcuts";
import { PageNav } from "@/features/sidebar/page-nav";
import { cn } from "@/lib/utils";
import { useOverlayStore } from "./overlay-store";
import { ResizeHandle } from "./resize-handle";
import { closeSidebarOnNarrowScreen, useSidebarStore } from "./sidebar-store";
import { shellStrings } from "./strings";
import { UserMenu } from "./user-menu";

type SidebarProps = {
  me: Me;
  shellRef: RefObject<HTMLDivElement | null>;
};

export function Sidebar({ me, shellRef }: SidebarProps) {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  const setSearchOpen = useOverlayStore((state) => state.setSearchOpen);

  return (
    <aside
      id="app-sidebar"
      aria-label={shellStrings.sidebarLabel}
      // Saat dilipat, isi sidebar tidak boleh bisa difokus atau dibaca pembaca layar.
      inert={collapsed}
      className={cn(
        "fixed inset-y-0 left-0 z-30 flex w-(--sidebar-width) max-w-[85vw] flex-col border-r bg-sidebar text-sidebar-foreground",
        // Buka-tutup hanya menganimasikan transform; lebarnya sendiri tidak dianimasikan.
        "transition-transform duration-200 ease-snappy",
        collapsed && "-translate-x-full",
      )}
    >
      <div className="grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2 py-3">
        <BrandLogo className="col-start-2" />
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                className="justify-self-end"
                aria-label={shellStrings.collapseSidebar}
                onClick={() => setCollapsed(true)}
              />
            }
          >
            <PanelLeftClose aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent side="right">
            {shellStrings.collapseSidebar} · {shellStrings.sidebarShortcut}
          </TooltipContent>
        </Tooltip>
      </div>

      <nav aria-label={shellStrings.pagesNavLabel} className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-col gap-0.5 px-2 py-1">
          <button
            type="button"
            aria-keyshortcuts="Control+K Meta+K"
            onClick={() => setSearchOpen(true)}
            // Chunk palet pencarian diunduh begitu tombolnya disentuh, sebelum diklik.
            onPointerEnter={preloadSearch}
            onFocus={preloadSearch}
            className="flex h-(--row-height) w-full items-center gap-2 rounded-md px-2 text-left text-sm outline-none transition-colors duration-120 ease-snappy hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 flex-1 truncate">{searchStrings.open}</span>
            <KbdGroup aria-hidden="true">
              {comboKeys(GLOBAL_SHORTCUTS.search).map((key) => (
                <Kbd key={key} className="bg-foreground/8">
                  {key}
                </Kbd>
              ))}
            </KbdGroup>
          </button>
          <Link
            to="/"
            activeOptions={{ exact: true }}
            onClick={closeSidebarOnNarrowScreen}
            className="group relative flex h-(--row-height) items-center gap-2 rounded-md px-2 text-sm outline-none transition-colors duration-120 ease-snappy hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium"
          >
            {/* Indikator item aktif: salah satu tempat ungu brand dipakai sebagai aksen. */}
            <span
              aria-hidden="true"
              className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand opacity-0 group-data-[status=active]:opacity-100"
            />
            <Home aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{shellStrings.home}</span>
          </Link>
        </div>
        <PageNav />
      </nav>

      <div className="flex shrink-0 flex-col gap-1 border-t p-2">
        <TrashDialog />
        <UserMenu me={me} />
      </div>

      <ResizeHandle shellRef={shellRef} />
    </aside>
  );
}
