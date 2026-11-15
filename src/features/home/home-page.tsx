import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { pagesQueryOptions } from "@/features/pages/queries";
import { pageStrings } from "@/features/pages/strings";
import { usePageActions } from "@/features/pages/use-page-actions";
import { PageIcon } from "@/features/sidebar/page-row";
import { homeStrings } from "./strings";

const RECENT_COUNT = 8;

/** Beranda: sapaan, tombol halaman baru, dan halaman yang terakhir diubah. */
export function HomePage({ userName }: { userName: string }) {
  const firstName = userName.trim().split(/\s+/)[0] || userName;
  const { data: pages } = useQuery(pagesQueryOptions);
  const actions = usePageActions();

  const recent = useMemo(
    () =>
      [...(pages ?? [])]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, RECENT_COUNT),
    [pages],
  );

  return (
    <div className="mx-auto flex w-full max-w-(--content-max-width) flex-col gap-8 px-6 py-16">
      <div className="flex flex-col gap-2">
        <h1 className="font-bold text-4xl tracking-tight">{homeStrings.greeting(firstName)}</h1>
        <p className="text-muted-foreground">
          {pages && pages.length === 0 ? homeStrings.empty : homeStrings.body}
        </p>
      </div>

      <Button className="w-fit" onClick={() => actions.create(null)}>
        <Plus aria-hidden="true" data-icon="inline-start" />
        {pageStrings.newPage}
      </Button>

      {recent.length > 0 ? (
        <section aria-labelledby="recent-pages" className="flex flex-col gap-2">
          <h2 id="recent-pages" className="font-medium text-muted-foreground text-xs">
            {pageStrings.recentPages}
          </h2>
          <ul className="-mx-2 flex flex-col gap-0.5">
            {recent.map((page) => (
              <li key={page.id}>
                <Link
                  to="/p/$pageId"
                  params={{ pageId: page.id }}
                  className="flex h-8 items-center gap-2 rounded-md px-2 text-sm outline-none transition-colors duration-120 ease-snappy hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <PageIcon page={page} />
                  <span className={page.title ? "truncate" : "truncate text-muted-foreground"}>
                    {page.title || pageStrings.untitled}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
