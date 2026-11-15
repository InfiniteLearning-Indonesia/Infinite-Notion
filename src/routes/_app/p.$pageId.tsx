import { createFileRoute } from "@tanstack/react-router";
import { PageView } from "@/features/pages/page-view";

export const Route = createFileRoute("/_app/p/$pageId")({
  component: PageRoute,
});

function PageRoute() {
  const { pageId } = Route.useParams();
  // `key` membuat state judul (dan nanti editor) dibuat ulang saat pindah halaman.
  return <PageView key={pageId} pageId={pageId} />;
}
