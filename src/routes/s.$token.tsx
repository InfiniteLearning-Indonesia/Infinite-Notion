import { createFileRoute } from "@tanstack/react-router";
import { SharePage } from "@/features/share/share-page";

// Link view: di luar layout `_app`, tanpa sesi, tanpa sidebar dan topbar aplikasi.
export const Route = createFileRoute("/s/$token")({
  component: ShareRoute,
});

function ShareRoute() {
  const { token } = Route.useParams();
  return <SharePage key={token} token={token} />;
}
