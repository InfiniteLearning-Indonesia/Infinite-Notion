import { QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createPage,
  duplicatePage,
  duplicateTitle,
  flushPageActions,
  movePage,
  renamePage,
  reorderFavorite,
  resetPageActions,
  restorePage,
  setFavorite,
  sortFavorites,
  TITLE_DEBOUNCE_MS,
  TITLE_MAX_LENGTH,
  trashPage,
  updatePageMeta,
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

describe("reorderFavorite", () => {
  const favorites = [
    { pageId: "a", position: "a0" },
    { pageId: "b", position: "a1" },
    { pageId: "c", position: "a2" },
  ];
  const order = () =>
    sortFavorites(getFavorites(queryClient) ?? []).map((favorite) => favorite.pageId);

  it("urutan langsung berubah, lalu posisi barunya dikirim", async () => {
    queryClient.setQueryData(favoritesQueryKey, favorites);
    reorderFavorite(queryClient, "c", "a");
    expect(order()).toEqual(["c", "a", "b"]);

    reorderFavorite(queryClient, "c", null);
    expect(order()).toEqual(["a", "b", "c"]);

    await flushPageActions();
    expect(keysOf(calls)).toEqual([
      "PUT /api/pages/:id/favorite c",
      "PUT /api/pages/:id/favorite c",
    ]);
    const sent = calls[1]?.body?.position as string;
    expect(sent > "a1").toBe(true);
  });

  it("jika server menolak, posisi lama kembali dan toast muncul", async () => {
    queryClient.setQueryData(favoritesQueryKey, favorites);
    handlers.set("PUT /api/pages/:id/favorite", () => fail(500, "INTERNAL_ERROR"));
    reorderFavorite(queryClient, "a", null);
    expect(order()).toEqual(["b", "c", "a"]);

    await flushPageActions();
    expect(order()).toEqual(["a", "b", "c"]);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.favorite);
  });

  it("bukan favorit atau tidak berpindah: tidak mengirim apa pun", async () => {
    queryClient.setQueryData(favoritesQueryKey, favorites);
    reorderFavorite(queryClient, "x", "a");
    reorderFavorite(queryClient, "a", "a");
    reorderFavorite(queryClient, "c", null);
    await flushPageActions();
    expect(calls).toEqual([]);
  });

  it("favorit tujuan yang sudah hilang: ditaruh paling akhir", () => {
    queryClient.setQueryData(favoritesQueryKey, favorites);
    reorderFavorite(queryClient, "a", "hilang");
    expect(order()).toEqual(["b", "c", "a"]);
  });
});

describe("updatePageMeta", () => {
  it("ikon dan cover langsung berubah di cache, lalu hanya yang berubah yang dikirim", async () => {
    seed([makePage("a", { icon: "📌" })]);
    updatePageMeta(queryClient, "a", { icon: "🚀", coverUrl: "/api/files/x" });

    expect(getPage(queryClient, "a")).toMatchObject({ icon: "🚀", coverUrl: "/api/files/x" });
    await flushPageActions();
    expect(calls).toEqual([
      { key: "PATCH /api/pages/:id a", body: { icon: "🚀", coverUrl: "/api/files/x" } },
    ]);
    expect(getPage(queryClient, "a")?.updatedAt).toBe(SERVER_TIME);
  });

  it("nilai yang sama dengan sekarang tidak dikirim", async () => {
    seed([makePage("a", { icon: "📌" })]);
    updatePageMeta(queryClient, "a", { icon: "📌", coverUrl: null });
    await flushPageActions();
    expect(calls).toEqual([]);
  });

  it("ikon bisa dihapus", async () => {
    seed([makePage("a", { icon: "📌" })]);
    updatePageMeta(queryClient, "a", { icon: null });
    expect(getPage(queryClient, "a")?.icon).toBeNull();
    await flushPageActions();
    expect(calls[0]?.body).toEqual({ icon: null });
  });

  it("jika gagal, nilai lama dikembalikan dan user diberi tahu", async () => {
    seed([makePage("a", { icon: "📌", coverUrl: null })]);
    handlers.set("PATCH /api/pages/:id", () => fail(500, "INTERNAL_ERROR"));
    updatePageMeta(queryClient, "a", { icon: "🚀", coverUrl: "/api/files/x" });
    await flushPageActions();

    expect(getPage(queryClient, "a")).toMatchObject({ icon: "📌", coverUrl: null });
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.update);
  });

  it("kegagalan perubahan lama tidak membatalkan perubahan yang lebih baru", async () => {
    seed([makePage("a", { icon: null })]);
    const first = deferred<Response>();
    handlers.set("PATCH /api/pages/:id", () => first.promise);
    updatePageMeta(queryClient, "a", { icon: "🚀" });
    await vi.advanceTimersByTimeAsync(0);

    handlers.set("PATCH /api/pages/:id", (call) => serverPage("a", call.body as Partial<Page>));
    updatePageMeta(queryClient, "a", { icon: "🌱" });
    first.resolve(fail(500, "INTERNAL_ERROR"));
    await flushPageActions();

    expect(getPage(queryClient, "a")?.icon).toBe("🌱");
  });
});

describe("duplicatePage", () => {
  const duplicated =
    (extra: Page[] = []): Handler =>
    (call) => {
      const sourceId = call.key.split(" ")[2] as string;
      const source = getPage(queryClient, sourceId) as Page;
      const root: Page = {
        ...source,
        id: call.body?.id as string,
        title: duplicateTitle(source.title),
        position: call.body?.position as string,
        updatedAt: SERVER_TIME,
      };
      return Response.json({ pages: [root, ...extra] }, { status: 201 });
    };

  it("baris duplikat langsung muncul tepat di bawah halaman asal", () => {
    handlers.set("POST /api/pages/:id/duplicate", duplicated());
    const [a, b] = pagesFrom("a\nb") as [Page, Page];
    seed([{ ...a, title: "Notulen", icon: "📝" }, b]);

    const result = duplicatePage(queryClient, "a", "u");
    const copy = getPage(queryClient, result?.page.id ?? "");

    expect(copy).toMatchObject({ title: "Notulen (salinan)", icon: "📝", parentId: null });
    expect(copy && copy.position > a.position && copy.position < b.position).toBe(true);
  });

  it("mengirim ID dan posisi buatan client, lalu memasukkan halaman di dalamnya dari server", async () => {
    const child = makePage("anak-salinan", { parentId: "nanti", title: "Anak" });
    handlers.set("POST /api/pages/:id/duplicate", (call) =>
      duplicated([{ ...child, parentId: call.body?.id as string }])(call),
    );
    seed(pagesFrom("a\n  anak"));

    const result = duplicatePage(queryClient, "a", "u");
    expect(await result?.done).toBe(true);

    expect(calls[0]).toMatchObject({
      key: "POST /api/pages/:id/duplicate a",
      body: { id: result?.page.id, position: result?.page.position },
    });
    expect(getPage(queryClient, "anak-salinan")?.parentId).toBe(result?.page.id);
    expect(getPage(queryClient, result?.page.id ?? "")?.updatedAt).toBe(SERVER_TIME);
  });

  it("jika server menolak, baris duplikat dicabut lagi dan user diberi tahu", async () => {
    handlers.set("POST /api/pages/:id/duplicate", () => fail(500, "INTERNAL_ERROR"));
    seed(pagesFrom("a"));
    const result = duplicatePage(queryClient, "a", "u");
    expect(await result?.done).toBe(false);

    expect(idsOf()).toEqual(["a"]);
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.duplicate);
  });

  it("halaman yang isinya terlalu banyak diberi pesan sendiri", async () => {
    handlers.set("POST /api/pages/:id/duplicate", () => fail(409, "PAGE_TREE_TOO_LARGE"));
    seed(pagesFrom("a"));
    await duplicatePage(queryClient, "a", "u")?.done;
    expect(toast.error).toHaveBeenCalledWith(pageStrings.errors.duplicateTooLarge);
  });

  it("halaman yang tidak ada di cache tidak diduplikat", () => {
    seed([]);
    expect(duplicatePage(queryClient, "tidak-ada", "u")).toBeNull();
    expect(calls).toEqual([]);
  });
});

describe("duplicateTitle", () => {
  it("menambahkan akhiran; halaman tanpa judul memakai nama bawaan", () => {
    expect(duplicateTitle("Notulen")).toBe("Notulen (salinan)");
    expect(duplicateTitle("  ")).toBe(`${pageStrings.untitled} (salinan)`);
  });

  it("tetap dalam batas panjang judul", () => {
    const title = duplicateTitle("j".repeat(TITLE_MAX_LENGTH));
    expect(title).toHaveLength(TITLE_MAX_LENGTH);
    expect(title.endsWith(" (salinan)")).toBe(true);
  });
});
