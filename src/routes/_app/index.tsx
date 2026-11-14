import { createFileRoute } from "@tanstack/react-router";
import { HomePlaceholder } from "@/features/home/home-placeholder";

export const Route = createFileRoute("/_app/")({
  component: HomePlaceholder,
});
