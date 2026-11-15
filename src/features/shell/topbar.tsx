import { PanelLeftOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useSidebarStore } from "./sidebar-store";
import { shellStrings } from "./strings";

type TopbarProps = {
  workspaceName: string;
  /** Nama halaman yang sedang dibuka. Fase 2 mengisinya dengan jalur halaman bersarang. */
  current: string;
};

export function Topbar({ workspaceName, current }: TopbarProps) {
  const collapsed = useSidebarStore((state) => state.collapsed);
  const setCollapsed = useSidebarStore((state) => state.setCollapsed);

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
      <nav aria-label={shellStrings.breadcrumbLabel} className="min-w-0">
        <ol className="flex items-center gap-1.5 text-sm">
          <li className="truncate text-muted-foreground">{workspaceName}</li>
          <li aria-hidden="true" className="text-muted-foreground">
            /
          </li>
          <li aria-current="page" className="truncate font-medium">
            {current}
          </li>
        </ol>
      </nav>
    </header>
  );
}
