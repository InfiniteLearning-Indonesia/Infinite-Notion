import { ImageIcon, SmilePlus } from "lucide-react";
import { type ChangeEvent, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { resolveFileUrl } from "@/features/files/file-url";
import { uploadWithProgress } from "@/features/files/upload-with-progress";
import { CoverImage } from "./cover-image";
import { CoverPicker } from "./cover-picker";
import { IconPicker } from "./icon-picker";
import { pageStrings } from "./strings";
import type { Page } from "./types";
import { usePageActions } from "./use-page-actions";

/** Tipe yang oleh server dikirim untuk ditampilkan langsung; hanya ini yang bisa jadi cover. */
const COVER_MIME_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"];

/** Tombol-tombol yang baru tampil saat areanya di-hover atau difokus; di layar sentuh selalu tampil. */
const revealOnHover =
  "opacity-0 transition-opacity duration-120 ease-snappy focus-within:opacity-100 [@media(hover:none)]:opacity-100";

/** Memilih gambar dari perangkat, mengunggahnya ke halaman ini, lalu menjadikannya cover. */
function useCoverUpload(page: Page, maxUploadBytes: number) {
  const actions = usePageActions();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Dikosongkan supaya memilih berkas yang sama lagi tetap memicu `change`.
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const uploaded = await uploadWithProgress(file, {
        pageId: page.id,
        maxBytes: maxUploadBytes,
      });
      // Server yang menentukan tipenya dari isi berkas, bukan dari nama atau pilihan user.
      if (!COVER_MIME_TYPES.includes(uploaded.mime)) {
        toast.error(pageStrings.errors.coverNotImage);
        return;
      }
      actions.setCover(page.id, uploaded.url);
    } catch {
      // Pesan kegagalannya sudah ditampilkan `uploadWithProgress`.
    } finally {
      setBusy(false);
    }
  }

  const input = (
    <input
      ref={inputRef}
      type="file"
      accept={COVER_MIME_TYPES.join(",")}
      aria-label={pageStrings.coverFileLabel}
      tabIndex={-1}
      className="sr-only"
      onChange={onChange}
    />
  );
  return { input, busy, choose: () => inputRef.current?.click() };
}

/** Gambar cover selebar halaman, dengan tombol ganti dan hapus. */
export function PageCover({ page, maxUploadBytes }: { page: Page; maxUploadBytes: number }) {
  const actions = usePageActions();
  const upload = useCoverUpload(page, maxUploadBytes);
  if (!page.coverUrl) return null;

  return (
    <div className="group/cover relative h-[30dvh] max-h-72 min-h-36 w-full bg-muted">
      <CoverImage src={resolveFileUrl(page.coverUrl)} />
      <div
        className={`absolute right-4 bottom-3 flex items-center gap-1 group-hover/cover:opacity-100 has-data-popup-open:opacity-100 ${revealOnHover}`}
      >
        <CoverPicker
          trigger={<Button variant="secondary" size="sm" disabled={upload.busy} />}
          uploading={upload.busy}
          onUpload={upload.choose}
          onLink={(url) => actions.setCover(page.id, url)}
        >
          {pageStrings.changeCover}
        </CoverPicker>
        <Button variant="secondary" size="sm" onClick={() => actions.setCover(page.id, null)}>
          {pageStrings.removeCover}
        </Button>
      </div>
      {upload.input}
    </div>
  );
}

/**
 * Baris di atas judul: ikon halaman (jika ada) dan tombol untuk menambah ikon atau cover.
 * Tombol tambah hanya tampil saat area kepala halaman di-hover atau difokus, supaya halaman
 * tetap tenang saat dibaca.
 */
export function PageHeaderControls({
  page,
  maxUploadBytes,
}: {
  page: Page;
  maxUploadBytes: number;
}) {
  const actions = usePageActions();
  const upload = useCoverUpload(page, maxUploadBytes);
  const pick = (emoji: string) => actions.setIcon(page.id, emoji);
  const remove = () => actions.setIcon(page.id, null);

  return (
    <div className="flex flex-col items-start gap-1">
      {page.icon ? (
        <IconPicker
          hasIcon
          onPick={pick}
          onRemove={remove}
          trigger={
            <button
              type="button"
              aria-label={`${pageStrings.changeIcon}: ${page.icon}`}
              className="-ml-1 flex size-16 items-center justify-center rounded-lg text-5xl leading-none outline-none transition-colors duration-120 ease-snappy hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-accent"
            />
          }
        >
          {page.icon}
        </IconPicker>
      ) : null}

      {page.icon && page.coverUrl ? null : (
        <div
          className={`-ml-2 flex h-7 items-center gap-0.5 group-hover/header:opacity-100 has-data-popup-open:opacity-100 ${revealOnHover}`}
        >
          {page.icon ? null : (
            <IconPicker
              hasIcon={false}
              onPick={pick}
              onRemove={remove}
              trigger={<Button variant="ghost" size="sm" className="text-muted-foreground" />}
            >
              <SmilePlus aria-hidden="true" data-icon="inline-start" />
              {pageStrings.addIcon}
            </IconPicker>
          )}
          {page.coverUrl ? null : (
            <CoverPicker
              trigger={
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-muted-foreground"
                  disabled={upload.busy}
                />
              }
              uploading={upload.busy}
              onUpload={upload.choose}
              onLink={(url) => actions.setCover(page.id, url)}
            >
              <ImageIcon aria-hidden="true" data-icon="inline-start" />
              {pageStrings.addCover}
            </CoverPicker>
          )}
        </div>
      )}
      {upload.input}
    </div>
  );
}
