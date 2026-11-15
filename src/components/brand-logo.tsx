import { cn } from "@/lib/utils";
import { commonStrings } from "./strings";

/**
 * Identitas aplikasi di halaman masuk dan sidebar.
 *
 * Sementara berupa wordmark teks dengan titik aksen ungu. Setelah file logo Infinite Learning
 * ditaruh di `src/assets/brand/` (AGENTS.md langkah 1.15), ganti isi komponen ini dengan
 * gambar logonya: satu versi untuk latar terang dan satu untuk latar gelap.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 font-semibold text-sm tracking-tight",
        className,
      )}
    >
      <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />
      <span className="truncate">{commonStrings.appName}</span>
    </span>
  );
}
