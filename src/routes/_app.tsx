import { createFileRoute, Outlet } from "@tanstack/react-router";

// Layout untuk semua halaman yang butuh login.
// Fase 1 menambahkan guard sesi (beforeLoad) dan app shell (sidebar + topbar) di sini.
export const Route = createFileRoute("/_app")({
  component: AppLayout,
});

function AppLayout() {
  return (
    <div className="min-h-dvh">
      <Outlet />
    </div>
  );
}
