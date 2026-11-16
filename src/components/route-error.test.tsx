import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RouteError, ShellRouteError } from "./route-error";
import { commonStrings } from "./strings";

/**
 * Router kecil dengan "kerangka" tiruan di route akar dan satu route anak yang gagal dirender
 * selama `broken` benar.
 */
function renderBrokenRoute(errorComponent: typeof ShellRouteError) {
  const state = { broken: true };
  const rootRoute = createRootRoute({
    component: () => (
      <div>
        <nav aria-label="kerangka">Sidebar</nav>
        <Outlet />
      </div>
    ),
  });
  const child = createRoute({
    getParentRoute: () => rootRoute,
    path: "/",
    component: () => {
      if (state.broken) throw new Error("gagal dirender");
      return <p>Isi halaman</p>;
    },
    errorComponent,
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([child]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  // React mencetak error yang ditangkap boundary; di test ini memang disengaja.
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { state, restore: () => consoleError.mockRestore() };
}

describe("error per route", () => {
  it("route yang gagal hanya mengganti area kontennya; kerangka di luarnya tetap tampil", async () => {
    const { restore } = renderBrokenRoute(ShellRouteError);
    expect(await screen.findByRole("alert")).toHaveTextContent(commonStrings.errorTitle);
    expect(screen.getByRole("navigation", { name: "kerangka" })).toBeVisible();
    // Versi di dalam kerangka tidak membuat landmark `main` kedua.
    expect(screen.queryByRole("main")).toBeNull();
    restore();
  });

  it("Coba lagi merender ulang route yang tadinya gagal", async () => {
    const { state, restore } = renderBrokenRoute(ShellRouteError);
    const retry = await screen.findByRole("button", { name: commonStrings.retry });
    state.broken = false;
    fireEvent.click(retry);
    expect(await screen.findByText("Isi halaman")).toBeVisible();
    expect(screen.queryByRole("alert")).toBeNull();
    restore();
  });

  it("versi layar penuh punya landmark main sendiri", async () => {
    const { restore } = renderBrokenRoute(RouteError);
    expect(await screen.findByRole("main")).toHaveTextContent(commonStrings.errorTitle);
    restore();
  });
});
