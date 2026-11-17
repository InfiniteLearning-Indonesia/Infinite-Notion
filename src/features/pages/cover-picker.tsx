import { Upload } from "lucide-react";
import {
  type FormEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { loadImage, parseCoverLink } from "./cover-link";
import { pageStrings } from "./strings";

function LinkForm({ onLink }: { onLink: (url: string) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const inputId = useId();
  const errorId = useId();
  // Jika pemilih ditutup selagi gambar masih diperiksa, hasilnya diabaikan: cover tidak
  // boleh tiba-tiba terpasang setelah user membatalkan.
  // Disetel ulang di setiap pemasangan: StrictMode (dev) melepas lalu memasang ulang komponen.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = parseCoverLink(value);
    if (!parsed.ok) {
      setError(parsed.error);
      return;
    }
    setError(null);
    setChecking(true);
    try {
      // Dipasang hanya jika gambarnya benar-benar bisa dimuat, supaya tautan rusak tidak
      // pernah menjadi cover.
      await loadImage(parsed.url);
      if (mounted.current) onLink(parsed.url);
    } catch {
      if (mounted.current) setError(pageStrings.errors.coverLinkUnreachable);
    } finally {
      if (mounted.current) setChecking(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-muted-foreground text-xs">
        {pageStrings.coverLinkLabel}
      </label>
      <div className="flex gap-1.5">
        <Input
          id={inputId}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder={pageStrings.coverLinkPlaceholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            if (error) setError(null);
          }}
          className="h-8"
        />
        <Button type="submit" variant="outline" size="sm" className="h-8" disabled={checking}>
          {checking ? pageStrings.coverLinkChecking : pageStrings.coverLinkSubmit}
        </Button>
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">{pageStrings.coverLinkHint}</p>
      )}
    </form>
  );
}

/**
 * Pemilih cover: unggah gambar dari perangkat, atau pakai tautan gambar https dari situs lain.
 * Input berkasnya milik pemanggil (di luar popover), karena popover sudah tertutup saat dialog
 * pilih berkas milik browser selesai.
 */
export function CoverPicker({
  trigger,
  children,
  uploading,
  onUpload,
  onLink,
}: {
  trigger: ReactElement;
  /** Isi tombol pembuka. */
  children: ReactNode;
  uploading: boolean;
  onUpload: () => void;
  onLink: (url: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent className="w-80 gap-3 p-3">
        <PopoverTitle className="sr-only">{pageStrings.coverPickerTitle}</PopoverTitle>
        <Button
          variant="outline"
          size="sm"
          disabled={uploading}
          onClick={() => {
            // Dialog berkas harus dibuka di dalam klik yang sama; baru kemudian popover ditutup.
            onUpload();
            setOpen(false);
          }}
        >
          <Upload aria-hidden="true" data-icon="inline-start" />
          {pageStrings.coverUpload}
        </Button>
        {open ? (
          <LinkForm
            onLink={(url) => {
              onLink(url);
              setOpen(false);
            }}
          />
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
