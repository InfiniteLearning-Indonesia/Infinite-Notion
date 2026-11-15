import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPage,
  flushPageActions,
  movePage,
  renamePage,
  resetPageActions,
  restorePage,
  setFavorite,
  TITLE_DEBOUNCE_MS,
  trashPage,
} from "./actions";
import { getFavorites, getPage, getPages } from "./cache";
import { favoritesQueryKey, pagesQueryKey } from "./queries";
import { pageStrings } from "./strings";
import { makePage, pagesFrom } from "./testing";
import type { Page } from "./types";

// API diganti client yang memanggil fetch tiruan; tidak ada jaringan dan tidak butuh env.
const { fetchMock, toast } = vi.hoisted(() => {
  const toastFn = Object.assign(vi.fn(), { error: vi.fn(), dismiss: vi.fn() });
  return { fetchMock: vi.fn<(request: Request) => Promise<Response>>(), toast: toastFn };
});

vi.mock("@/lib/api/client", async () => {
  const { createApiClient } = await import("@/lib/api/create-client");
  return {
    api: createApiClient("http://api.test", ((request: Request) =>
      fetchMock(request)) as typeof fetch),
  };
});
vi.mock("sonner", () => ({ toast }));

type Call = { key: string; body: Record<string, unknown> | undefined };
type Handler = (call: Call) => Response | Promise<Response>;

const SERVER_TIME = "2026-06-01T08:00:00.000Z";
let queryClient: QueryClient;
let calls: Call[];
let handlers: Map<string, Handler>;

const fail = (status: number, code: string) =>
  Response.json({ error: { code, message: code, details: {} } }, { status });

/** Tiruan server: menjawab dengan halaman di cache ditambah perubahan yang diminta. */
function serverPage(id: string, patch: Partial<Page>): Response {
  const cached = getPage(queryClient, id) ?? makePage(id);
  return Response.json({ ...cached, ...patch, updatedAt: SERVER_TIME });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

const keysOf = (list: Call[]) => list.map((call) => call.key);
const idsOf = () => (getPages(queryClient) ?? []).map((page) => page.id).sort();

beforeEach(() => {
  vi.useFakeTimers();
  resetPageActions();
  toast.mockClear();
  toast.error.mockClear();
  toast.dismiss.mockClear();
  queryClient = new QueryClient();
  calls = [];
  handlers = new Map<string, Handler>([
    [
      "POST /api/pages",
      (call) =>
        Response.json(
          {
            ...call.body,
            icon: null,
            coverUrl: null,
            createdBy: "u",
            updatedBy: "u",
            createdAt: SERVER_TIME,
            updatedAt: SERVER_TIME,
          },
          { status: 201 },
        ),
    ],
    [
      "PATCH /api/pages/:id",
      (call) => serverPage(call.key.split(" ")[2] as string, call.body as Partial<Page>),
    ],
    [
      "POST /api/pages/:id/move",
      (call) => serverPage(call.key.split(" ")[2] as string, call.body as Partial<Page>),
    ],
    [
      "DELETE /api/pages/:id",
      (call) => Response.json({ ids: [call.key.split(" ")[2]], deletedAt: SERVER_TIME }),
    ],
    ["POST /api/pages/:id/restore", () => Response.json({ pages: [] })],
    [
      "PUT /api/pages/:id/favorite",
      (call) => Response.json({ pageId: call.key.split(" ")[2], ...call.body }),
    ],
    ["DELETE /api/pages/:id/favorite", () => new Response(null, { status: 204 })],
  ]);

  fetchMock.mockReset();
  fetchMock.mockImplementation(async (request) => {
    const path = new URL(request.url).pathname;
    const id = /^\/api\/pages\/([^/]+)/.exec(path)?.[1];
    const pattern = path.replace(/^(\/api\/pages\/)[^/]+/, "$1:id");
    const body = (await request
      .clone()
      .json()
      .catch(() => undefined)) as Call["body"];
    // Kunci panggilan: "<METHOD> <pola path> <id>", supaya test bisa memeriksa urutannya.
    const call: Call = { key: [request.method, pattern, id].filter(Boolean).join(" "), body };
    calls.push(call);
    const handler = handlers.get(`${request.method} ${pattern}`);
    if (!handler) throw new Error(`tidak ada handler untuk ${call.key}`);
    return handler(call);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

function seed(pages: Page[]) {
  queryClient.setQueryData(pagesQueryKey, pages);
}

describe("createPage", () => {
  it("halaman langsung ada di cache, di ujung daftar induknya, sebelum server menjawab", () => {
    seed(pagesFrom("a\nb"));
    const { page } = createPage(queryClient, { parentId: null, userId: "u" });

    expect(getPage(queryClient, page.id)).toMatchObject({ title: "", parentId: null });
    const last = pagesFrom("a\nb").at(-1) as Page;
    expect(page.position > last.position).toBe(true);
    expect(page.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/);
  });

  it("mengirim ID buatan client dan memakai versi server setelah jawaban datang", async () => {
    seed([]);
    const { page, done } = createPage(queryClient, { parentId: null, userId: "u" });
    expect(await done).toBe(true);

    expect(calls[0]).toMatchObject({
      key: "POST /api/pages",
      body: { id: page.id, parentId: null, position: page.position },
    });
    expect(getPage(queryClient, page.id)?.updatedAt).toBe(SERVER_TIME);
  });

  it("jika server menolak, halaman dicabut lagi dan user diberi tahu", async () => {
    seed([makePage("a")]);
    handlers.set("POST /api/pages", () => fail(500, "INTERNAL_ERROR"));
    const { done } = createPage(queryClient, { parentId: null, userId: "u" });

    expect(await done).toBe(false);
    expect(idsOf()).toEqual(["a"]);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.create);
  });

  it("server tidak terjangkau dilaporkan sebagai masalah koneksi", async () => {
    seed([]);
    handlers.set("POST /api/pages", () => Promise.reject(new TypeError("Failed to fetch")));
    const { done } = createPage(queryClient, { parentId: null, userId: "u" });
    expect(await done).toBe(false);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.network);
  });

  it("anak dari halaman yang baru dibuat menunggu induknya sampai di server", async () => {
    seed([]);
    const gate = deferred<void>();
    const original = handlers.get("POST /api/pages") as Handler;
    let first = true;
    handlers.set("POST /api/pages", async (call) => {
      if (first) {
        first = false;
        await gate.promise;
      }
      return original(call);
    });

    const parent = createPage(queryClient, { parentId: null, userId: "u" });
    const child = createPage(queryClient, { parentId: parent.page.id, userId: "u" });
    await vi.advanceTimersByTimeAsync(0);
    // Hanya induk yang sudah dikirim; anak belum, walau keduanya sudah ada di cache.
    expect(calls).toHaveLength(1);
    expect(idsOf()).toHaveLength(2);

    gate.resolve();
    await Promise.all([parent.done, child.done]);
    expect(calls.map((call) => call.body?.id)).toEqual([parent.page.id, child.page.id]);
  });
});

describe("renamePage", () => {
  it("cache berubah di setiap ketikan, tetapi hanya judul terakhir yang dikirim", async () => {
    seed([makePage("a", { title: "" })]);
    for (const title of ["R", "Ra", "Rap", "Rapat"]) renamePage(queryClient, "a", title);

    expect(getPage(queryClient, "a")?.title).toBe("Rapat");
    expect(calls).toHaveLength(0);

    await vi.advanceTimersByTimeAsync(TITLE_DEBOUNCE_MS);
    await flushPageActions();
    expect(calls).toEqual([{ key: "PATCH /api/pages/:id a", body: { title: "Rapat" } }]);
  });

  it("immediate mengirim tanpa menunggu jeda", async () => {
    seed([makePage("a", { title: "Lama" })]);
    renamePage(queryClient, "a", "Baru", { immediate: true });
    await flushPageActions();
    expect(calls).toEqual([{ key: "PATCH /api/pages/:id a", body: { title: "Baru" } }]);
  });

  it("judul yang sama dengan sekarang tidak dikirim", async () => {
    seed([makePage("a", { title: "Tetap" })]);
    renamePage(queryClient, "a", "Tetap", { immediate: true });
    await flushPageActions();
    expect(calls).toHaveLength(0);
  });

  it("baris baru diganti spasi", () => {
    seed([makePage("a", { title: "" })]);
    renamePage(queryClient, "a", "Baris satu\nbaris dua");
    expect(getPage(queryClient, "a")?.title).toBe("Baris satu baris dua");
  });

  it("jika gagal, judul kembali ke yang terakhir tersimpan dan user diberi tahu", async () => {
    seed([makePage("a", { title: "Tersimpan" })]);
    handlers.set("PATCH /api/pages/:id", () => fail(500, "INTERNAL_ERROR"));
    renamePage(queryClient, "a", "Gagal 1");
    renamePage(queryClient, "a", "Gagal 2", { immediate: true });
    await flushPageActions();

    expect(getPage(queryClient, "a")?.title).toBe("Tersimpan");
    expect(toast.error).toHaveBeenCalledExactlyOnceWith(pageStrings.errors.rename);
  });

  it("jawaban untuk ketikan lama tidak menimpa ketikan yang lebih baru", async () => {
    seed([makePage("a", { title: "" })]);
    const gate = deferred<void>();
    const original = handlers.get("PATCH /api/pages/:id") as Handler;
    let first = true;
    handlers.set("PATCH /api/pages/:id", async (call) => {
      if (first) {
        first = false;
        await gate.promise;
      }
      return original(call);
    });

    renamePage(queryClient, "a", "Rap", { immediate: true });
    await vi.advanceTimersByTimeAsync(0);
    renamePage(queryClient, "a", "Rapat mingguan");

    gate.resolve();
    await vi.advanceTimersByTimeAsync(0);
    // Jawaban pertama ("Rap") sudah datang, tetapi ketikan terbaru tetap tampil.
    expect(getPage(queryClient, "a")?.title).toBe("Rapat mingguan");

    await vi.advanceTimersByTimeAsync(TITLE_DEBOUNCE_MS);
    await flushPageActions();
    expect(calls.map((call) => call.body?.title)).toEqual(["Rap", "Rapat mingguan"]);
    expect(getPage(queryClient, "a")).toMatchObject({
      title: "Rapat mingguan",
      updatedAt: SERVER_TIME,
    });
  });

  it("mengubah nama halaman yang baru dibuat menunggu pembuatannya selesai", async () => {
    seed([]);
    const { page } = createPage(queryClient, { parentId: null, userId: "u" });
    renamePage(queryClient, page.id, "Langsung diketik", { immediate: true });
    await flushPageActions();

    expect(keysOf(calls)).toEqual(["POST /api/pages", `PATCH /api/pages/:id ${page.id}`]);
    expect(getPage(queryClient, page.id)?.title).toBe("Langsung diketik");
  });
});

describe("movePage", () => {
  it("langsung pindah di cache, lalu memakai versi server", async () => {
    seed(pagesFrom("a\nb"));
    movePage(queryClient, "b", { parentId: "a", position: "a5" });
    expect(getPage(queryClient, "b")).toMatchObject({ parentId: "a", position: "a5" });

    await flushPageActions();
    expect(calls).toEqual([
      { key: "POST /api/pages/:id/move b", body: { parentId: "a", position: "a5" } },
    ]);
    expect(getPage(queryClient, "b")?.updatedAt).toBe(SERVER_TIME);
  });

  it("jika gagal, kembali ke tempat semula", async () => {
    const [a, b] = pagesFrom("a\nb") as [Page, Page];
    seed([a, b]);
    handlers.set("POST /api/pages/:id/move", () => fail(409, "PAGE_MOVE_CYCLE"));
    movePage(queryClient, "b", { parentId: "a", position: "a5" });
    await flushPageActions();

    expect(getPage(queryClient, "b")).toMatchObject({ parentId: null, position: b.position });
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.moveCycle);
  });
});

describe("trashPage dan restorePage", () => {
  const outline = "a\n  a1\n    a1x\nb";

  it("halaman dan seluruh turunannya langsung hilang; ID-nya dikembalikan", async () => {
    seed(pagesFrom(outline));
    const removed = trashPage(queryClient, "a");

    expect([...removed].sort()).toEqual(["a", "a1", "a1x"]);
    expect(idsOf()).toEqual(["b"]);
    expect(toast).toHaveBeenCalledWith(
      pageStrings.movedToTrash,
      expect.objectContaining({ action: expect.objectContaining({ label: pageStrings.undo }) }),
    );

    await flushPageActions();
    expect(keysOf(calls)).toEqual(["DELETE /api/pages/:id a"]);
  });

  it("jika gagal, semua halaman dikembalikan dan toast sukses ditarik", async () => {
    seed(pagesFrom(outline));
    toast.mockReturnValue("toast-1");
    handlers.set("DELETE /api/pages/:id", () => fail(500, "INTERNAL_ERROR"));
    trashPage(queryClient, "a");
    await flushPageActions();

    expect(idsOf()).toEqual(["a", "a1", "a1x", "b"]);
    expect(toast.dismiss).toHaveBeenCalledWith("toast-1");
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.delete);
  });

  it("Urungkan mengembalikan halaman seketika dan dikirim setelah penghapusannya", async () => {
    seed(pagesFrom(outline));
    trashPage(queryClient, "a");
    const options = toast.mock.calls[0]?.[1] as { action: { onClick: () => void } };
    options.action.onClick();

    expect(idsOf()).toEqual(["a", "a1", "a1x", "b"]);
    await flushPageActions();
    expect(keysOf(calls)).toEqual(["DELETE /api/pages/:id a", "POST /api/pages/:id/restore a"]);
  });

  it("jika pemulihan gagal, halaman yang sempat ditampilkan dicabut lagi", async () => {
    seed([makePage("b")]);
    handlers.set("POST /api/pages/:id/restore", () => fail(409, "PAGE_NOT_IN_TRASH"));
    restorePage(queryClient, "a", [makePage("a")]);
    expect(idsOf()).toEqual(["a", "b"]);

    await flushPageActions();
    expect(idsOf()).toEqual(["b"]);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.restore);
  });

  it("jawaban yang terlambat tidak memunculkan lagi halaman yang sudah dihapus", async () => {
    seed([makePage("a", { title: "Lama" })]);
    const gate = deferred<void>();
    const original = handlers.get("PATCH /api/pages/:id") as Handler;
    handlers.set("PATCH /api/pages/:id", async (call) => {
      await gate.promise;
      return original(call);
    });

    renamePage(queryClient, "a", "Baru", { immediate: true });
    await vi.advanceTimersByTimeAsync(0);
    trashPage(queryClient, "a");
    gate.resolve();
    await flushPageActions();

    expect(idsOf()).toEqual([]);
  });
});

describe("setFavorite", () => {
  it("menambah di urutan terakhir dan menghapus, keduanya seketika", async () => {
    queryClient.setQueryData(favoritesQueryKey, [{ pageId: "x", position: "a0" }]);
    setFavorite(queryClient, "a", true);

    const added = getFavorites(queryClient)?.find((item) => item.pageId === "a");
    expect(added && added.position > "a0").toBe(true);

    setFavorite(queryClient, "a", false);
    expect(getFavorites(queryClient)).toEqual([{ pageId: "x", position: "a0" }]);

    await flushPageActions();
    expect(keysOf(calls)).toEqual([
      "PUT /api/pages/:id/favorite a",
      "DELETE /api/pages/:id/favorite a",
    ]);
  });

  it("jika gagal, daftar favorit kembali seperti semula", async () => {
    queryClient.setQueryData(favoritesQueryKey, []);
    handlers.set("PUT /api/pages/:id/favorite", () => fail(500, "INTERNAL_ERROR"));
    setFavorite(queryClient, "a", true);
    await flushPageActions();

    expect(getFavorites(queryClient)).toEqual([]);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.favorite);
  });
});
