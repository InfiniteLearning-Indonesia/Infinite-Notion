import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { ShellNotFound } from "@/components/not-found";
import { ShellRouteError } from "@/components/route-error";
import { commonStrings } from "@/components/strings";
import { AccessPage } from "@/features/access/access-page";
import { accessStrings } from "@/features/access/strings";

export const Route = createFileRoute("/_app/pengaturan/akses")({
  component: AccessRoute,
  errorComponent: ShellRouteError,
  notFoundComponent: ShellNotFound,
});

function AccessRoute() {
  const { me } = Route.useRouteContext();
  useEffect(() => {
    document.title = `${accessStrings.title} · ${commonStrings.appName}`;
    return () => {
      document.title = commonStrings.appName;
    };
  }, []);
  return <AccessPage isOwner={me.role === "owner"} />;
}
