import { createFileRoute, redirect } from "@tanstack/react-router";
import { LoginPage } from "@/features/auth/login-page";
import { loadMe } from "@/features/auth/me";
import { safeRedirectPath } from "@/features/auth/redirect";

type LoginSearch = {
  error?: string;
  redirect?: string;
};

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>): LoginSearch => ({
    ...(typeof search.error === "string" ? { error: search.error } : {}),
    ...(typeof search.redirect === "string" ? { redirect: search.redirect } : {}),
  }),
  beforeLoad: async ({ context }) => {
    // Sudah masuk? Langsung ke beranda. Jika server tidak terjangkau, tetap tampilkan
    // halaman masuk; kegagalannya akan terlihat saat tombol login ditekan.
    const me = await loadMe(context.queryClient).catch(() => null);
    if (me) throw redirect({ to: "/" });
  },
  component: LoginRoute,
});

function LoginRoute() {
  const search = Route.useSearch();
  return <LoginPage errorCode={search.error} redirectPath={safeRedirectPath(search.redirect)} />;
}
