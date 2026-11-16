import { type ErrorComponentProps, useRouter } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { commonStrings } from "./strings";

function ErrorNotice({ reset }: Partial<Pick<ErrorComponentProps, "reset">>) {
  const router = useRouter();
  return (
    <div
      role="alert"
      className="mx-auto flex w-full max-w-(--content-max-width) flex-1 flex-col justify-center gap-4 px-6 py-16"
    >
      <h1 className="font-bold text-2xl tracking-tight">{commonStrings.errorTitle}</h1>
      <p className="text-muted-foreground">{commonStrings.errorBody}</p>
      <Button
        variant="outline"
        className="w-fit"
        onClick={() => {
          // Memuat ulang data route, lalu merender ulang bagian yang gagal.
          void router.invalidate().finally(() => reset?.());
        }}
      >
        {commonStrings.retry}
      </Button>
    </div>
  );
}

/**
 * Ditampilkan saat sebuah route gagal dimuat atau gagal dirender, di luar kerangka aplikasi
 * (misalnya server tidak terjangkau saat memeriksa sesi). Memenuhi seluruh layar.
 */
export function RouteError({ reset }: Partial<ErrorComponentProps>) {
  return (
    <main className="flex min-h-dvh flex-col">
      <ErrorNotice reset={reset} />
    </main>
  );
}

/**
 * Versi untuk route di dalam kerangka aplikasi: hanya area konten yang diganti, sehingga
 * sidebar dan topbar tetap bisa dipakai untuk pindah ke halaman lain.
 */
export function ShellRouteError({ reset }: Partial<ErrorComponentProps>) {
  return <ErrorNotice reset={reset} />;
}
