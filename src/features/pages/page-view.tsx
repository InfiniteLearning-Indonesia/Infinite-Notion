import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { commonStrings } from "@/components/strings";
import { Button, buttonVariants } from "@/components/ui/button";
import { LazyPageEditor } from "@/features/editor/lazy-editor";
import type { PageEditorUser } from "@/features/editor/page-editor";
import { requestEditorFocus } from "@/features/editor/presence-store";
import { useRecentStore } from "@/features/search/recent-store";
import { consumeFreshPage, TITLE_MAX_LENGTH } from "./actions";
import { PageCover, PageHeaderControls } from "./page-header";
import { usePageTree } from "./queries";
import { pageStrings } from "./strings";
import type { Page } from "./types";
import { usePageActions } from "./use-page-actions";

// Kolom isi selebar --content-max-width, ditambah gutter samping. Gutter lebih lebar di layar
// sedang ke atas, karena di sanalah pegangan blok editor muncul. Lebar maksimum dihitung
// termasuk gutter supaya di layar sempit kolomnya tidak melebihi layar.
const column =
  "mx-auto flex w-full max-w-[calc(var(--content-max-width)+3rem)] flex-col px-6 md:max-w-[calc(var(--content-max-width)+7rem)] md:px-14";
const frame = `${column} pt-16 pb-24`;

/**
 * Judul halaman yang bisa diedit. Ketikan langsung terlihat di sidebar dan breadcrumb;
 * penyimpanannya ditunda sampai ketikan berhenti (lihat `renamePage`).
 */
function PageTitle({ page }: { page: Page }) {
  const actions = usePageActions();
  const [value, setValue] = useState(page.title);
  const ref = useRef<HTMLTextAreaElement>(null);

  // Nilai input disimpan sendiri supaya kursor tidak melompat. Perubahan dari luar (anggota
  // lain, atau ubah nama lewat sidebar) hanya diambil saat input ini tidak sedang difokus.
  useEffect(() => {
    if (document.activeElement !== ref.current) setValue(page.title);
  }, [page.title]);

  // Halaman yang baru dibuat langsung siap diketik judulnya.
  useEffect(() => {
    if (consumeFreshPage(page.id)) ref.current?.focus();
  }, [page.id]);

  return (
    <textarea
      ref={ref}
      rows={1}
      aria-label={pageStrings.titleLabel}
      placeholder={pageStrings.untitled}
      maxLength={TITLE_MAX_LENGTH}
      value={value}
      onChange={(event) => {
        const next = event.target.value.replace(/[\r\n]+/g, " ");
        setValue(next);
        actions.rename(page.id, next);
      }}
      onBlur={() => actions.rename(page.id, value, { immediate: true })}
      onKeyDown={(event) => {
        // Judul selalu satu paragraf; Enter pindah ke isi dokumen.
        if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
        event.preventDefault();
        requestEditorFocus();
      }}
      // Tinggi mengikuti isi (judul panjang turun baris). Penanda fokusnya adalah kursor
      // teks, seperti pada isi dokumen.
      className="field-sizing-content w-full resize-none bg-transparent font-bold text-4xl tracking-tight outline-none placeholder:text-muted-foreground/60"
    />
  );
}

function PageMissing() {
  return (
    <div className={`${frame} gap-4`}>
      <h1 className="font-bold text-2xl tracking-tight">{pageStrings.missingTitle}</h1>
      <p className="text-muted-foreground">{pageStrings.missingBody}</p>
      <Link to="/" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {pageStrings.backToHome}
      </Link>
    </div>
  );
}

/** Isi route `/p/$pageId`: cover, ikon, judul yang bisa diedit, lalu editor isi dokumen. */
export function PageView({
  pageId,
  user,
  maxUploadBytes,
}: {
  pageId: string;
  user: PageEditorUser;
  /** Ukuran terbesar satu unggahan, dalam byte (dari `/api/me`). */
  maxUploadBytes: number;
}) {
  const { data: tree, isPending, isError, refetch } = usePageTree();
  const page = tree?.byId.get(pageId);
  const title = page ? page.title || pageStrings.untitled : null;

  useEffect(() => {
    if (title === null) return;
    document.title = `${title} · ${commonStrings.appName}`;
    return () => {
      document.title = commonStrings.appName;
    };
  }, [title]);

  // Dicatat sebagai "terakhir dibuka" untuk palet pencarian, begitu halamannya terbukti ada.
  const exists = Boolean(page);
  useEffect(() => {
    if (exists) useRecentStore.getState().visit(pageId);
  }, [exists, pageId]);

  if (isPending) {
    return (
      <div className={`${frame} gap-4`} role="status" aria-label={pageStrings.pagesLoading}>
        <div className="h-9 w-2/3 rounded-md bg-foreground/10" />
        <div className="h-4 w-1/2 rounded-md bg-foreground/10" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className={`${frame} items-start gap-4`}>
        <p className="text-muted-foreground">{pageStrings.pagesLoadFailed}</p>
        <Button variant="outline" onClick={() => void refetch()}>
          {pageStrings.retry}
        </Button>
      </div>
    );
  }

  if (!page) return <PageMissing />;

  return (
    <article className="flex flex-col">
      <PageCover page={page} maxUploadBytes={maxUploadBytes} />
      <div className={`${column} gap-3 pb-24 ${page.coverUrl ? "pt-6" : "pt-12"}`}>
        {/* Tombol tambah ikon dan cover muncul saat area kepala ini di-hover atau difokus. */}
        <div className="group/header flex flex-col gap-1">
          <PageHeaderControls page={page} maxUploadBytes={maxUploadBytes} />
          <PageTitle page={page} />
        </div>
        <LazyPageEditor pageId={page.id} user={user} maxUploadBytes={maxUploadBytes} />
      </div>
    </article>
  );
}
