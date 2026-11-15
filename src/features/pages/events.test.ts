import { QueryClient } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getPages } from "./cache";
import { applyPageEvent } from "./events";
import { favoritesQueryKey, pagesQueryKey, trashQueryKey } from "./queries";
import { makePage } from "./testing";
import type { Page } from "./types";

// events.ts ikut mengimpor client API (lewat client-id) dan env; keduanya tidak dipakai di sini.
vi.mock("@/lib/env", () => ({ env: { apiUrl: "http://api.test", collabUrl: "ws://collab.test" } }));

const OWN = "tab-ini";
const OTHER = "tab-lain";
const T1 = "2026-03-01T10:00:00.000Z";
const T2 = "2026-03-01T10:00:05.000Z";

let queryClient: QueryClient;

function seed(pages: Page[]) {
  queryClient.setQueryData(pagesQueryKey, pages);
}

const titles = () =>
  Object.fromEntries((getPages(queryClient) ?? []).map((page) => [page.id, page.title]));

beforeEach(() => {
  queryClient = new QueryClient();
});

describe("applyPageEvent", () => {
  it("menambahkan halaman baru dari anggota lain", () => {
    seed([makePage("a")]);
    applyPageEvent(
      queryClient,
      { type: "page.created", origin: OTHER, page: makePage("b", { title: "Baru" }) },
      OWN,
    );
    expect(titles()).toEqual({ a: "a", b: "Baru" });
  });

  it("memperbarui halaman jika versi dari server lebih baru", () => {
    seed([makePage("a", { title: "Lama", updatedAt: T1 })]);
    applyPageEvent(
      queryClient,
      {
        type: "page.updated",
        origin: OTHER,
        page: makePage("a", { title: "Baru", updatedAt: T2 }),
      },
      OWN,
    );
    expect(titles()).toEqual({ a: "Baru" });
  });

  it("mengabaikan versi yang lebih lama dari cache (event terlambat)", () => {
    seed([makePage("a", { title: "Terbaru", updatedAt: T2 })]);
    applyPageEvent(
      queryClient,
      {
        type: "page.updated",
        origin: OTHER,
        page: makePage("a", { title: "Basi", updatedAt: T1 }),
      },
      OWN,
    );
    expect(titles()).toEqual({ a: "Terbaru" });
  });

  it("idempoten: event yang sama diterapkan dua kali memberi hasil yang sama", () => {
    seed([makePage("a", { updatedAt: T1 })]);
    const event = {
      type: "page.moved" as const,
      origin: OTHER,
      page: makePage("a", { parentId: null, position: "b0", updatedAt: T2 }),
    };
    applyPageEvent(queryClient, event, OWN);
    const once = getPages(queryClient);
    applyPageEvent(queryClient, event, OWN);
    expect(getPages(queryClient)).toEqual(once);
    expect(getPages(queryClient)).toHaveLength(1);
  });

  it("melewati event yang berasal dari tab ini sendiri", () => {
    seed([makePage("a", { title: "Ketikan terbaru", updatedAt: T1 })]);
    applyPageEvent(
      queryClient,
      {
        type: "page.updated",
        origin: OWN,
        page: makePage("a", { title: "Ketikan sebelumnya", updatedAt: T2 }),
      },
      OWN,
    );
    expect(titles()).toEqual({ a: "Ketikan terbaru" });
  });

  it("event tanpa origin selalu diterapkan", () => {
    seed([makePage("a", { title: "Lama", updatedAt: T1 })]);
    applyPageEvent(
      queryClient,
      { type: "page.updated", origin: null, page: makePage("a", { title: "Baru", updatedAt: T2 }) },
      OWN,
    );
    expect(titles()).toEqual({ a: "Baru" });
  });

  it("menghapus semua halaman dalam batch yang dihapus dan menandai sampah untuk diambil ulang", () => {
    seed([makePage("a"), makePage("a1", { parentId: "a" }), makePage("b")]);
    queryClient.setQueryData(trashQueryKey, []);
    applyPageEvent(
      queryClient,
      { type: "page.deleted", origin: OTHER, ids: ["a", "a1"], deletedAt: T2 },
      OWN,
    );
    expect(titles()).toEqual({ b: "b" });
    expect(queryClient.getQueryState(trashQueryKey)?.isInvalidated).toBe(true);
    // Diterapkan lagi: tidak ada yang berubah dan tidak error.
    applyPageEvent(
      queryClient,
      { type: "page.deleted", origin: OTHER, ids: ["a", "a1"], deletedAt: T2 },
      OWN,
    );
    expect(titles()).toEqual({ b: "b" });
  });

  it("mengembalikan halaman yang di-restore dan menandai favorit untuk diambil ulang", () => {
    seed([makePage("b")]);
    queryClient.setQueryData(favoritesQueryKey, []);
    applyPageEvent(
      queryClient,
      {
        type: "page.restored",
        origin: OTHER,
        pages: [makePage("a", { updatedAt: T2 }), makePage("a1", { parentId: "a", updatedAt: T2 })],
      },
      OWN,
    );
    expect(Object.keys(titles()).sort()).toEqual(["a", "a1", "b"]);
    expect(queryClient.getQueryState(favoritesQueryKey)?.isInvalidated).toBe(true);
  });

  it("tidak melakukan apa-apa jika daftar halaman belum dimuat", () => {
    applyPageEvent(queryClient, { type: "page.created", origin: OTHER, page: makePage("a") }, OWN);
    expect(getPages(queryClient)).toBeUndefined();
  });
});
