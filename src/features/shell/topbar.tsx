import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { PanelLeftOpen } from "lucide-react";
import { useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { EditorStatus } from "@/features/editor/editor-status";
import { Breadcrumbs } from "@/features/pages/breadcrumbs";
import { pagesQueryOptions } from "@/features/pages/queries";
import type { Page } from "@/features/pages/types";
import { ShareButton } from "@/features/share/share-dialog";
import { useSidebarStore } from "./sidebar-store";
import { shellStrings } from "./strings";

export function Topbar({
  workspaceName,
  canShare,
}: {
  workspaceName: string;
  /** Pemilik workspace boleh membuat link view untuk halaman yang dibuka. */
  canShare: boolean;
}) {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const pageId = useParams({ strict: false, select: (params) => params.pageId });
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);
  // Tombol Bagikan hanya untuk halaman yang memang ada (bukan alamat halaman yang salah atau
  // yang sudah dihapus). Halaman yang baru dibuat langsung ada di cache, jadi tidak menunggu.
  const selectExists = useCallback(
    (pages: readonly Page[]) => pages.some((page) => page.id === pageId),
    [pageId],
  );
  const { data: pageExists = false } = useQuery({
    ...pagesQueryOptions,
    select: selectExists,
    enabled: Boolean(pageId),
  });

  return (
    <header className="sticky top-0 z-10 flex h-(--topbar-height) shrink-0 items-center gap-2 border-b bg-background px-3">
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={shellStrings.expandSidebar}
                aria-controls="app-sidebar"
                aria-expanded={false}
                onClick={() => setCollapsed(false)}
              />
            }
          >
            <PanelLeftOpen aria-hidden="true" />
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {shellStrings.expandSidebar} · {shellStrings.sidebarShortcut}
          </TooltipContent>
        </Tooltip>
      ) : null}
      <Breadcrumbs workspaceName={workspaceName} />
      <EditorStatus />
      {canShare && pageId && pageExists ? <ShareButton key={pageId} pageId={pageId} /> : null}
    </header>
  );
}
