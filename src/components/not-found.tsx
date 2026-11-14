import { Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { commonStrings } from "./strings";

export function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-(--content-max-width) flex-col justify-center gap-4 px-6">
      <h1 className="font-bold text-2xl tracking-tight">{commonStrings.notFoundTitle}</h1>
      <p className="text-muted-foreground">{commonStrings.notFoundBody}</p>
      <Link to="/" className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {commonStrings.backToHome}
      </Link>
    </main>
  );
}
