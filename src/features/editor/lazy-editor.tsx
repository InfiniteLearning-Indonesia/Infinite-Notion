import { Component, lazy, type ReactNode, Suspense } from "react";
import { Button } from "@/components/ui/button";
import type { PageEditorUser } from "./page-editor";
import { editorStrings } from "./strings";

const load = () => import("./page-editor");
const PageEditor = lazy(load);

/**
 * Mulai mengunduh chunk editor. Dipanggil loader route halaman, yang oleh router dijalankan
 * saat link halaman di-hover, sehingga editor biasanya sudah siap ketika halaman dibuka.
 */
export function preloadEditor(): void {
  void load().catch(() => {
    // Kegagalan di sini ditangani saat editor benar-benar dirender (lihat EditorBoundary).
  });
}

type BoundaryState = { failed: boolean };

/** Chunk editor gagal diunduh (koneksi putus saat pertama membuka): tawarkan coba lagi. */
class EditorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { failed: false };

  static getDerivedStateFromError(): BoundaryState {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="flex flex-col items-start gap-3" role="alert">
        <p className="text-muted-foreground">{editorStrings.loadFailed}</p>
        <Button variant="outline" onClick={() => window.location.reload()}>
          {editorStrings.retry}
        </Button>
      </div>
    );
  }
}

export function LazyPageEditor({ pageId, user }: { pageId: string; user: PageEditorUser }) {
  return (
    <EditorBoundary>
      <Suspense
        fallback={<div className="min-h-40" role="status" aria-label={editorStrings.loading} />}
      >
        <PageEditor pageId={pageId} user={user} />
      </Suspense>
    </EditorBoundary>
  );
}
