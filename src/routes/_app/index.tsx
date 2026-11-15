import { createFileRoute } from "@tanstack/react-router";
import { HomePage } from "@/features/home/home-page";

export const Route = createFileRoute("/_app/")({
  component: HomeRoute,
});

function HomeRoute() {
  const { me } = Route.useRouteContext();
  return <HomePage userName={me.user.name} />;
}
