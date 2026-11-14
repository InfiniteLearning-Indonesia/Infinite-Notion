import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { authStrings } from "./strings";

// Halaman masuk sementara. Fase 1 menyambungkan tombolnya ke Google SSO.
export function LoginPlaceholder() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-6">
      <div className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6 text-card-foreground">
        <h1 className="font-semibold text-xl tracking-tight">{authStrings.loginTitle}</h1>
        <Button disabled>{authStrings.loginWithGoogle}</Button>
        <p className="text-muted-foreground text-sm">{authStrings.loginNotReady}</p>
        <Link to="/" className="w-fit text-sm underline underline-offset-4">
          {authStrings.backToHome}
        </Link>
      </div>
    </main>
  );
}
