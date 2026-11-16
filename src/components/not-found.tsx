import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { commonStrings } from "./strings";

function NotFoundNotice() {
  return (
    <div className="mx-auto flex w-full max-w-(--content-max-width) flex-1 flex-col justify-center gap-4 px-6 py-16">
      <h1 className="font-bold text-2xl tracking-tight">{commonStrings.notFoundTitle}</h1>
      <p className="text-muted-foreground">{commonStrings.notFoundBody}</p>
      <Link to="/" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {commonStrings.backToHome}
      </Link>
    </div>
  );
}

/** Alamat yang tidak dikenal, di luar kerangka aplikasi. Memenuhi seluruh layar. */
export function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col">
      <NotFoundNotice />
    </main>
  );
}

/** Versi untuk route di dalam kerangka aplikasi: sidebar dan topbar tetap tampil. */
export function ShellNotFound() {
  return <NotFoundNotice />;
}
