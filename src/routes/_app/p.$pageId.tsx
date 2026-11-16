import { createFileRoute } from "@tanstack/react-router";
import { ShellNotFound } from "@/components/not-found";
import { ShellRouteError } from "@/components/route-error";
import { preloadEditor } from "@/features/editor/lazy-editor";
import { PageView } from "@/features/pages/page-view";

export const Route = createFileRoute("/_app/p/$pageId")({
  // Router menjalankan loader saat link halaman di-hover, jadi chunk editor sudah diunduh
  // sebelum halamannya dibuka.
  loader: () => preloadEditor(),
  component: PageRoute,
  // Kegagalan di sini hanya mengganti area konten; sidebar dan topbar tetap bisa dipakai.
  errorComponent: ShellRouteError,
  notFoundComponent: ShellNotFound,
});

function PageRoute() {
  const { pageId } = Route.useParams();
  const { me } = Route.useRouteContext();
  // `key` membuat state judul dan editor dibuat ulang saat pindah halaman.
  return (
    <PageView
      key={pageId}
      pageId={pageId}
      user={me.user}
      maxUploadBytes={me.limits.maxUploadBytes}
    />
  );
}
