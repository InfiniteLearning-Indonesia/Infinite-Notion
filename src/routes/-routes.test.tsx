import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NotFound } from "@/components/not-found";
import { RouteError } from "@/components/route-error";
import { commonStrings } from "@/components/strings";
import type { Me } from "@/features/auth/me";
import { authStrings } from "@/features/auth/strings";
import { pageStrings } from "@/features/pages/strings";
import { makePage } from "@/features/pages/testing";
import type { Page } from "@/features/pages/types";
import { shellStrings } from "@/features/shell/strings";
import { routeTree } from "@/routeTree.gen";

// API diganti client yang memanggil fetch tiruan; tidak ada jaringan dan tidak butuh env.
const { fetchMock, signInWithGoogle } = vi.hoisted(() => ({
  fetchMock: vi.fn<(request: Request) => Promise<Response>>(),
  signInWithGoogle: vi.fn<(redirectPath: string) => Promise<void>>(),
}));

vi.mock("@/lib/api/client", async () => {
  const { createApiClient } = await import("@/lib/api/create-client");
  return {
    api: createApiClient("http://api.test", ((request: Request) =>
      fetchMock(request)) as typeof fetch),
    setUnauthorizedHandler: vi.fn(),
    setAccessRevokedHandler: vi.fn(),
    notifyUnauthorized: vi.fn(),
    notifyAccessRevoked: vi.fn(),
    ACCOUNT_NOT_ALLOWED: "ACCOUNT_NOT_ALLOWED",
  };
});

// Editor butuh IndexedDB dan WebSocket yang tidak ada di jsdom; ia diuji lewat e2e.
vi.mock("@/features/editor/lazy-editor", () => ({
  LazyPageEditor: ({ pageId }: { pageId: string }) => (
    <div data-testid="editor" data-page={pageId} />
  ),
  preloadEditor: vi.fn(),
}));

vi.mock("@/features/auth/auth-client", () => ({
  signInWithGoogle,
  signOut: vi.fn(async () => {}),
}));

const alya: Me = {
  user: {
    id: "019a0000-0000-7000-8000-000000000001",
    name: "Alya Putri",
    email: "alya@contoh.id",
    image: null,
  },
  workspace: {
    id: "019a0000-0000-7000-8000-0000000000aa",
    name: "Infinite Learning",
    slug: "infinite-learning",
  },
  role: "owner",
  limits: { maxUploadBytes: 25 * 1024 * 1024 },
};

/** Tiruan server: sesi sesuai `me`, dan daftar halaman berisi `pages`. */
function sessionIs(me: Me | null, pages: Page[] = []) {
  fetchMock.mockImplementation(async (request) => {
    if (!me) {
      return Response.json(
        { error: { code: "UNAUTHENTICATED", message: "Kamu belum masuk", details: {} } },
        { status: 401 },
      );
    }
    const path = new URL(request.url).pathname;
    if (path === "/api/me") return Response.json(me);
    if (path === "/api/pages") return Response.json({ pages });
    if (path === "/api/favorites") return Response.json({ favorites: [] });
    if (path === "/api/trash") return Response.json({ pages: [] });
    return Response.json(
      { error: { code: "NOT_FOUND", message: "x", details: {} } },
      { status: 404 },
    );
  });
}

function renderAt(path: string) {
  const queryClient = new QueryClient();
  const router = createRouter({
    routeTree,
    context: { queryClient },
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultNotFoundComponent: NotFound,
    defaultErrorComponent: RouteError,
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

beforeEach(() => {
  fetchMock.mockReset();
  signInWithGoogle.mockReset();
  signInWithGoogle.mockResolvedValue(undefined);
  window.localStorage.clear();
});

describe("guard sesi", () => {
  it("belum masuk: / dialihkan ke halaman masuk", async () => {
    sessionIs(null);
    const router = renderAt("/");
    expect(
      await screen.findByRole("heading", { name: authStrings.loginTitle }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/login");
    // Beranda adalah tujuan bawaan, jadi tidak ditulis sebagai ?redirect.
    expect(router.state.location.search).toEqual({});
  });

  it("sudah masuk: /login dialihkan ke beranda", async () => {
    sessionIs(alya);
    const router = renderAt("/login");
    expect(await screen.findByRole("heading", { name: "Selamat datang, Alya" })).toBeVisible();
    expect(router.state.location.pathname).toBe("/");
  });

  it("server bermasalah: menampilkan halaman error dengan tombol coba lagi", async () => {
    fetchMock.mockImplementation(async () =>
      Response.json(
        { error: { code: "INTERNAL_ERROR", message: "x", details: {} } },
        { status: 500 },
      ),
    );
    renderAt("/");
    expect(await screen.findByRole("heading", { name: commonStrings.errorTitle })).toBeVisible();
    expect(screen.getByRole("button", { name: commonStrings.retry })).toBeEnabled();
  });
});

describe("app shell", () => {
  it("menampilkan sidebar, lokasi, dan nama user", async () => {
    sessionIs(alya);
    renderAt("/");
    expect(await screen.findByRole("heading", { name: "Selamat datang, Alya" })).toBeVisible();

    const sidebar = screen.getByRole("complementary", { name: shellStrings.sidebarLabel });
    expect(
      within(sidebar).getByRole("img", { name: commonStrings.brandLogoLabel }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: shellStrings.home })).toHaveAttribute("href", "/");
    expect(
      screen.getByRole("button", { name: new RegExp(`^${shellStrings.userMenu}`) }),
    ).toHaveTextContent("Alya Putri");

    const location = screen.getByRole("navigation", { name: shellStrings.breadcrumbLabel });
    expect(location).toHaveTextContent("Infinite Learning");
    expect(location).toHaveTextContent(shellStrings.home);
  });

  it("sidebar bisa ditutup dan dibuka lagi; saat tertutup isinya tidak bisa difokus", async () => {
    sessionIs(alya);
    renderAt("/");
    const sidebar = await screen.findByRole("complementary", { name: shellStrings.sidebarLabel });
    expect(sidebar).not.toHaveAttribute("inert");

    fireEvent.click(screen.getByRole("button", { name: shellStrings.collapseSidebar }));
    await waitFor(() => expect(sidebar).toHaveAttribute("inert"));

    fireEvent.click(screen.getByRole("button", { name: shellStrings.expandSidebar }));
    await waitFor(() => expect(sidebar).not.toHaveAttribute("inert"));
  });

  it("Ctrl+\\ membuka-tutup sidebar", async () => {
    sessionIs(alya);
    renderAt("/");
    const sidebar = await screen.findByRole("complementary", { name: shellStrings.sidebarLabel });
    fireEvent.keyDown(window, { key: "\\", ctrlKey: true });
    await waitFor(() => expect(sidebar).toHaveAttribute("inert"));
    fireEvent.keyDown(window, { key: "\\", ctrlKey: true });
    await waitFor(() => expect(sidebar).not.toHaveAttribute("inert"));
  });
});

describe("halaman", () => {
  const parent = makePage("019a0000-0000-7000-8000-00000000000a", { title: "Proyek" });
  const child = makePage("019a0000-0000-7000-8000-00000000000b", {
    title: "Catatan rapat",
    parentId: parent.id,
  });

  it("menampilkan judul yang bisa diedit dan jalur induknya di topbar", async () => {
    sessionIs(alya, [parent, child]);
    renderAt(`/p/${child.id}`);

    expect(await screen.findByRole("textbox", { name: pageStrings.titleLabel })).toHaveValue(
      "Catatan rapat",
    );
    const location = screen.getByRole("navigation", { name: shellStrings.breadcrumbLabel });
    expect(location).toHaveTextContent("Infinite Learning");
    expect(within(location).getByRole("link", { name: "Proyek" })).toHaveAttribute(
      "href",
      `/p/${parent.id}`,
    );
    expect(within(location).getByText("Catatan rapat")).toHaveAttribute("aria-current", "page");
    await waitFor(() => expect(document.title).toBe(`Catatan rapat · ${commonStrings.appName}`));
    // Editor isi dipasang untuk halaman yang sedang dibuka.
    expect(screen.getByTestId("editor")).toHaveAttribute("data-page", child.id);
  });

  it("halaman tanpa judul ditampilkan sebagai Tanpa judul", async () => {
    const untitled = makePage("019a0000-0000-7000-8000-00000000000c", { title: "" });
    sessionIs(alya, [untitled]);
    renderAt(`/p/${untitled.id}`);

    const title = await screen.findByRole("textbox", { name: pageStrings.titleLabel });
    expect(title).toHaveValue("");
    expect(title).toHaveAttribute("placeholder", pageStrings.untitled);
    const location = screen.getByRole("navigation", { name: shellStrings.breadcrumbLabel });
    expect(location).toHaveTextContent(pageStrings.untitled);
  });

  it("alamat halaman yang tidak ada menampilkan pesan, masih di dalam app shell", async () => {
    sessionIs(alya, [parent]);
    renderAt("/p/019a0000-0000-7000-8000-0000000000ff");

    expect(await screen.findByRole("heading", { name: pageStrings.missingTitle })).toBeVisible();
    expect(screen.getByRole("complementary", { name: shellStrings.sidebarLabel })).toBeVisible();
    expect(screen.getByRole("link", { name: pageStrings.backToHome })).toHaveAttribute("href", "/");
  });

  it("beranda menampilkan halaman yang terakhir diubah dan tombol halaman baru", async () => {
    sessionIs(alya, [parent, child]);
    renderAt("/");

    const recent = await screen.findByRole("region", { name: pageStrings.recentPages });
    expect(within(recent).getByRole("link", { name: "Proyek" })).toHaveAttribute(
      "href",
      `/p/${parent.id}`,
    );
    expect(screen.getByRole("button", { name: pageStrings.newPage })).toBeEnabled();
  });
});

describe("halaman masuk", () => {
  it("tombol Google memulai login dengan tujuan beranda", async () => {
    sessionIs(null);
    renderAt("/login");
    fireEvent.click(await screen.findByRole("button", { name: authStrings.loginWithGoogle }));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledWith("/"));
  });

  it("meneruskan ?redirect yang aman sebagai tujuan setelah login", async () => {
    sessionIs(null);
    renderAt("/login?redirect=%2Fp%2Fabc");
    fireEvent.click(await screen.findByRole("button", { name: authStrings.loginWithGoogle }));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledWith("/p/abc"));
  });

  it("mengabaikan ?redirect ke situs lain", async () => {
    sessionIs(null);
    renderAt("/login?redirect=%2F%2Fsitus-jahat.example");
    fireEvent.click(await screen.findByRole("button", { name: authStrings.loginWithGoogle }));
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledWith("/"));
  });

  it("menampilkan pesan saat akun ditolak gerbang domain", async () => {
    sessionIs(null);
    renderAt("/login?error=email_not_allowed");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      authStrings.errors.email_not_allowed,
    );
  });

  it("menampilkan pesan saat server tidak terjangkau ketika tombol ditekan", async () => {
    sessionIs(null);
    signInWithGoogle.mockRejectedValue(new Error("Failed to fetch"));
    renderAt("/login");
    fireEvent.click(await screen.findByRole("button", { name: authStrings.loginWithGoogle }));
    expect(await screen.findByRole("alert")).toHaveTextContent(authStrings.errors.unreachable);
    expect(screen.getByRole("button", { name: authStrings.loginWithGoogle })).toBeEnabled();
  });
});

describe("alamat tak dikenal", () => {
  it("menampilkan halaman tidak ditemukan", async () => {
    sessionIs(null);
    renderAt("/alamat-yang-tidak-ada");
    expect(
      await screen.findByRole("heading", { name: commonStrings.notFoundTitle }),
    ).toBeInTheDocument();
  });
});
