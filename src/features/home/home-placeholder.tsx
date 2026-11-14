import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { homeStrings } from "./strings";

// Halaman sementara Fase 0: membuktikan font, token warna, dan komponen shadcn terpasang.
// Fase 1 menggantinya dengan app shell.
export function HomePlaceholder() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-(--content-max-width) flex-col justify-center gap-6 px-6">
      <span className="inline-flex w-fit items-center gap-2 rounded-full border px-2.5 py-1 font-medium text-muted-foreground text-xs">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-brand" />
        {homeStrings.badge}
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="font-bold text-4xl tracking-tight">{homeStrings.title}</h1>
        <p className="text-muted-foreground">{homeStrings.subtitle}</p>
      </div>
      <Link to="/login" className={buttonVariants({ className: "w-fit" })}>
        {homeStrings.goToLogin}
      </Link>
    </main>
  );
}
