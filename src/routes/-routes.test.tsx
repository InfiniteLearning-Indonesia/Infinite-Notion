import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NotFound } from "@/components/not-found";
import { commonStrings } from "@/components/strings";
import { authStrings } from "@/features/auth/strings";
import { homeStrings } from "@/features/home/strings";
import { routeTree } from "@/routeTree.gen";

function renderAt(path: string) {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultNotFoundComponent: NotFound,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
}

describe("route", () => {
  it("/ menampilkan halaman beranda sementara", async () => {
    renderAt("/");
    expect(await screen.findByRole("heading", { name: homeStrings.title })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: homeStrings.goToLogin })).toHaveAttribute(
      "href",
      "/login",
    );
  });

  it("/login menampilkan halaman masuk dengan tombol Google yang belum aktif", async () => {
    renderAt("/login");
    expect(
      await screen.findByRole("heading", { name: authStrings.loginTitle }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: authStrings.loginWithGoogle })).toBeDisabled();
  });

  it("alamat tak dikenal menampilkan halaman tidak ditemukan", async () => {
    renderAt("/alamat-yang-tidak-ada");
    expect(
      await screen.findByRole("heading", { name: commonStrings.notFoundTitle }),
    ).toBeInTheDocument();
  });
});
