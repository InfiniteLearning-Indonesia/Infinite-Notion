import { beforeEach, describe, expect, it } from "vitest";
import { makePage, pagesFrom } from "@/features/pages/testing";
import { buildTree } from "@/features/pages/tree";
import type { Page } from "@/features/pages/types";
import {
  matchTitles,
  mergeResults,
  normalize,
  recentItems,
  type ServerResult,
  titleRank,
} from "./local-search";
import { RECENT_MAX, useRecentStore } from "./recent-store";

const titled = (id: string, title: string, updatedAt = "2026-01-01T00:00:00.000Z"): Page =>
  makePage(id, { title, updatedAt });

const serverResult = (id: string, snippet: ServerResult["snippet"] = null): ServerResult => ({
  id,
  title: id,
  icon: null,
  parentId: null,
  updatedAt: "2026-01-01T00:00:00.000Z",
  snippet,
});

describe("normalize", () => {
  it("huruf kecil tanpa tanda diakritik", () => {
    expect(normalize("Café SEÑOR")).toBe("cafe senor");
  });
});

describe("titleRank", () => {
  it.each([
    ["Rapat mingguan", "rapat", 0],
    ["Rapat mingguan", "RAPAT MING", 0],
    ["Notulen rapat", "rapat", 1],
    ["Notulen rapat", "rap", 1],
    ["Persiapan", "siap", 2],
    ["Rapat mingguan", "mingguan rapat", 1],
    ["Café", "cafe", 0],
  ])("%j dengan kueri %j berperingkat %i", (title, query, rank) => {
    expect(titleRank(title, query)).toBe(rank);
  });

  it.each([
    ["Rapat mingguan", "anggaran"],
    ["Rapat mingguan", "rapat anggaran"],
    ["Rapat mingguan", "   "],
    ["", "rapat"],
  ])("%j dengan kueri %j tidak cocok", (title, query) => {
    expect(titleRank(title, query)).toBeNull();
  });
});

describe("matchTitles", () => {
  const pages = [
    titled("mengandung", "Persiapan rapat tahunan"),
    titled("awalan-lama", "Rapat lama", "2026-01-01T00:00:00.000Z"),
    titled("awalan-baru", "Rapat baru", "2026-03-01T00:00:00.000Z"),
    titled("lain", "Anggaran"),
  ];

  it("judul yang diawali kueri lebih dulu, lalu yang terakhir diubah", () => {
    expect(matchTitles(pages, "rapat", 10).map((page) => page.id)).toEqual([
      "awalan-baru",
      "awalan-lama",
      "mengandung",
    ]);
  });

  it("dibatasi sejumlah yang diminta", () => {
    expect(matchTitles(pages, "rapat", 2)).toHaveLength(2);
  });

  it("kueri kosong tidak mencocokkan apa pun", () => {
    expect(matchTitles(pages, "  ", 10)).toEqual([]);
  });
});

describe("mergeResults", () => {
  const pages = pagesFrom(`
    proyek
      notulen
    arsip
  `);
  const tree = buildTree(pages);
  const page = (id: string) => pages.find((item) => item.id === id) as Page;

  it("kecocokan lokal tetap di atas; hasil server hanya menambah baris di bawahnya", () => {
    const items = mergeResults({
      tree,
      local: [page("arsip")],
      server: [serverResult("notulen", [{ text: "rapat", match: true }]), serverResult("arsip")],
      untitled: "Tanpa judul",
      limit: 10,
    });
    expect(items.map((item) => item.id)).toEqual(["arsip", "notulen"]);
    expect(items[1]?.snippet).toEqual([{ text: "rapat", match: true }]);
  });

  it("cuplikan dari server ditempelkan ke kecocokan lokal yang sama", () => {
    const snippet = [{ text: "isi", match: true }];
    const [item] = mergeResults({
      tree,
      local: [page("arsip")],
      server: [serverResult("arsip", snippet)],
      untitled: "Tanpa judul",
      limit: 10,
    });
    expect(item?.snippet).toEqual(snippet);
  });

  it("menyertakan jalur induk, dan judul diambil dari cache (bukan dari jawaban server)", () => {
    const [item] = mergeResults({
      tree,
      local: [],
      server: [{ ...serverResult("notulen"), title: "judul lama di server" }],
      untitled: "Tanpa judul",
      limit: 10,
    });
    expect(item).toMatchObject({ id: "notulen", title: "notulen", path: ["proyek"] });
  });

  it("hasil server untuk halaman yang sudah tidak ada di daftar dilewati", () => {
    const items = mergeResults({
      tree,
      local: [],
      server: [serverResult("sudah-dihapus"), serverResult("arsip")],
      untitled: "Tanpa judul",
      limit: 10,
    });
    expect(items.map((item) => item.id)).toEqual(["arsip"]);
  });

  it("dibatasi sejumlah yang diminta", () => {
    const items = mergeResults({
      tree,
      local: [page("arsip"), page("proyek")],
      server: [serverResult("notulen")],
      untitled: "Tanpa judul",
      limit: 2,
    });
    expect(items).toHaveLength(2);
  });
});

describe("recentItems", () => {
  const pages = [
    titled("a", "A", "2026-01-01T00:00:00.000Z"),
    titled("b", "B", "2026-03-01T00:00:00.000Z"),
    titled("c", "C", "2026-02-01T00:00:00.000Z"),
  ];
  const tree = buildTree(pages);
  const ids = (recentIds: string[], limit: number) =>
    recentItems({ tree, pages, recentIds, untitled: "Tanpa judul", limit }).map((item) => item.id);

  it("yang terakhir dibuka lebih dulu, lalu dilengkapi yang terakhir diubah", () => {
    expect(ids(["a"], 3)).toEqual(["a", "b", "c"]);
  });

  it("halaman yang sudah dihapus dilewati, dan tidak ada yang tampil dua kali", () => {
    expect(ids(["hilang", "c", "c"], 2)).toEqual(["c", "b"]);
  });

  it("tanpa riwayat, memakai yang terakhir diubah", () => {
    expect(ids([], 2)).toEqual(["b", "c"]);
  });
});

describe("useRecentStore", () => {
  beforeEach(() => useRecentStore.setState({ ids: [] }));

  it("halaman yang dibuka pindah ke depan tanpa duplikat", () => {
    const { visit } = useRecentStore.getState();
    visit("a");
    visit("b");
    visit("a");
    expect(useRecentStore.getState().ids).toEqual(["a", "b"]);
  });

  it("hanya menyimpan sejumlah halaman terakhir", () => {
    const { visit } = useRecentStore.getState();
    for (let index = 0; index < RECENT_MAX + 5; index += 1) visit(`p${index}`);
    const { ids } = useRecentStore.getState();
    expect(ids).toHaveLength(RECENT_MAX);
    expect(ids[0]).toBe(`p${RECENT_MAX + 4}`);
  });
});
