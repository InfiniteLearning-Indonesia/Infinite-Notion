import { createFileRoute } from "@tanstack/react-router";
import { LoginPlaceholder } from "@/features/auth/login-placeholder";

export const Route = createFileRoute("/login")({
  component: LoginPlaceholder,
});
