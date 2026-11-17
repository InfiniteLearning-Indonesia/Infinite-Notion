import { Link, useParams, useRouterState } from "@tanstack/react-router";
import { Fragment } from "react";
import { accessStrings } from "@/features/access/strings";
import { shellStrings } from "@/features/shell/strings";
import { usePageTree } from "./queries";
import { pageStrings } from "./strings";
import { ancestorsOf } from "./tree";
import type { Page } from "./types";

/** Paling banyak leluhur yang ditampilkan sebelum bagian tengahnya diringkas menjadi "…". */
const MAX_ANCESTORS = 3;

function Separator() {
  return (
    <li aria-hidden="true" className="shrink-0 text-muted-foreground">
      /
    </li>
  );
}

/** Nama lokasi untuk route selain halaman dokumen. */
const ROUTE_TITLES: Record<string, string> = {
  "/pengaturan/akses": accessStrings.title,
};

/** Lokasi di topbar: workspace, leluhur halaman (bisa diklik), lalu halaman yang sedang dibuka. */
export function Breadcrumbs({ workspaceName }: { workspaceName: string }) {
  const pageId = useParams({ strict: false, select: (params) => params.pageId });
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: tree } = usePageTree();

  const page = pageId ? tree?.byId.get(pageId) : undefined;
  const ancestors = page && tree ? ancestorsOf(tree, page.id) : [];
  const shown: (Page | "gap")[] =
    ancestors.length > MAX_ANCESTORS
      ? [ancestors[0] as Page, "gap", ...ancestors.slice(-(MAX_ANCESTORS - 1))]
      : ancestors;

  let current: string = ROUTE_TITLES[pathname] ?? shellStrings.home;
  if (pageId) {
    if (page) current = page.title || pageStrings.untitled;
    // Daftar halaman masih dimuat: jangan sempat menampilkan "tidak ditemukan".
    else current = tree ? pageStrings.missingTitle : "";
  }

  return (
    <nav aria-label={shellStrings.breadcrumbLabel} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        <li className="shrink truncate text-muted-foreground">{workspaceName}</li>
        {shown.map((item) =>
          item === "gap" ? (
            <Fragment key="gap">
              <Separator />
              <li className="shrink-0 text-muted-foreground">…</li>
            </Fragment>
          ) : (
            <Fragment key={item.id}>
              <Separator />
              <li className="min-w-0 shrink">
                <Link
                  to="/p/$pageId"
                  params={{ pageId: item.id }}
                  className="-mx-1 block truncate rounded-sm px-1 text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring/60"
                >
                  {item.title || pageStrings.untitled}
                </Link>
              </li>
            </Fragment>
          ),
        )}
        <Separator />
        <li aria-current="page" className="min-w-0 truncate font-medium">
          {current}
        </li>
      </ol>
    </nav>
  );
}
