import { createFileRoute, redirect } from "@tanstack/react-router";
import { consumeAccessRevoked, loadMe } from "@/features/auth/me";
import { AppShell } from "@/features/shell/app-shell";

// Layout untuk semua halaman yang butuh login: guard sesi + app shell.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ context, location }) => {
    const me = await loadMe(context.queryClient);
    if (!me) {
      if (consumeAccessRevoked()) {
        throw redirect({ to: "/login", search: { error: "access_revoked" } });
      }
      const target = `${location.pathname}${location.searchStr}`;
      throw redirect({
        to: "/login",
        // Beranda adalah tujuan bawaan, jadi tidak perlu ditulis di URL.
        search: target === "/" ? {} : { redirect: target },
      });
    }
    return { me };
  },
  component: AppLayout,
});

function AppLayout() {
  const { me } = Route.useRouteContext();
  return <AppShell me={me} />;
}
