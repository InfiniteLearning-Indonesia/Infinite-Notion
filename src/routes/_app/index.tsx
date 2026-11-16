import { createFileRoute } from "@tanstack/react-router";
import { ShellNotFound } from "@/components/not-found";
import { ShellRouteError } from "@/components/route-error";
import { HomePage } from "@/features/home/home-page";

export const Route = createFileRoute("/_app/")({
  component: HomeRoute,
  // Kegagalan di sini hanya mengganti area konten; sidebar dan topbar tetap bisa dipakai.
  errorComponent: ShellRouteError,
  notFoundComponent: ShellNotFound,
});

function HomeRoute() {
  const { me } = Route.useRouteContext();
  return <HomePage userName={me.user.name} />;
}
