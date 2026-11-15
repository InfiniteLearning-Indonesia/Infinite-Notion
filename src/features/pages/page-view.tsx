import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { commonStrings } from "@/components/strings";
import { Button, buttonVariants } from "@/components/ui/button";
import { PageIcon } from "@/features/sidebar/page-row";
import { consumeFreshPage, TITLE_MAX_LENGTH } from "./actions";
import { usePageTree } from "./queries";
import { pageStrings } from "./strings";
import type { Page } from "./types";
import { usePageActions } from "./use-page-actions";

const frame = "mx-auto flex w-full max-w-(--content-max-width) flex-col px-6 pt-16 pb-24";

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
        // Judul selalu satu paragraf; Enter tidak membuat baris baru.
        if (event.key === "Enter") event.preventDefault();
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

/** Isi route `/p/$pageId`. Editor dokumen dipasang di sini pada Fase 3. */
export function PageView({ pageId }: { pageId: string }) {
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
    <article className={`${frame} gap-3`}>
      {page.icon ? <PageIcon page={page} className="w-auto text-left text-5xl" /> : null}
      <PageTitle page={page} />
      <p className="text-muted-foreground">{pageStrings.bodyPlaceholder}</p>
    </article>
  );
}
