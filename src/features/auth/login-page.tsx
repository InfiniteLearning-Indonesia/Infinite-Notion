import { useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "./auth-client";
import { authStrings, loginErrorMessage } from "./strings";
import "./login-page.css";

type LoginPageProps = {
  /** Kode error dari `?error=`, hasil redirect Better Auth. */
  errorCode?: string | undefined;
  /** Path tujuan setelah login berhasil (sudah disaring). */
  redirectPath: string;
};

export function LoginPage({ errorCode, redirectPath }: LoginPageProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const message = failed ? authStrings.errors.unreachable : loginErrorMessage(errorCode);

  async function handleLogin() {
    setPending(true);
    setFailed(false);
    try {
      // Jika berhasil, browser langsung berpindah ke Google; tombol tetap "pending".
      await signInWithGoogle(redirectPath);
    } catch {
      setFailed(true);
      setPending(false);
    }
  }

  return (
    <main className="relative isolate flex min-h-dvh items-center justify-center px-6 py-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
      >
        <div className="login-light" />
      </div>
      <div className="flex w-full max-w-[25rem] flex-col gap-6 rounded-xl border bg-card p-6 text-card-foreground shadow-black/5 shadow-xl sm:p-8 dark:shadow-black/25">
        <BrandLogo className="h-10 self-center" />
        <div className="flex flex-col gap-2 text-center">
          <h1 className="font-semibold text-2xl tracking-tight">{authStrings.loginTitle}</h1>
          <p className="text-muted-foreground text-sm">{authStrings.loginSubtitle}</p>
        </div>
        {message ? (
          <p
            role="alert"
            className="rounded-lg bg-destructive/10 px-3 py-2 text-destructive text-sm"
          >
            {message}
          </p>
        ) : null}
        <Button size="lg" className="min-h-11" onClick={handleLogin} disabled={pending}>
          {pending ? authStrings.loginPending : authStrings.loginWithGoogle}
        </Button>
      </div>
    </main>
  );
}
