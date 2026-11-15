import { describe, expect, it } from "vitest";
import { projectDrop } from "./drop";
import { positionAtEnd, positionAtIndex, positionBetween } from "./position";
import { makePage, pagesFrom } from "./testing";
import {
  ancestorsOf,
  buildTree,
  childrenOf,
  comparePages,
  flattenTree,
  subtreeIds,
  type TreeRow,
} from "./tree";

const SAMPLE = `
  a
    a1
      a1x
    a2
  b
  c
    c1
`;

const idsOf = (list: readonly { id: string }[]) => list.map((page) => page.id);
const outline = (rows: TreeRow[]) => rows.map((row) => `${"  ".repeat(row.depth)}${row.page.id}`);
const allOpen = { a: true, a1: true, c: true };

describe("buildTree", () => {
  it("mengelompokkan halaman per induk dan mengurutkannya menurut position", () => {
    const tree = buildTree([
      makePage("kedua", { position: "a1" }),
      makePage("pertama", { position: "a0" }),
      makePage("anak", { parentId: "pertama", position: "a0" }),
    ]);
    expect(idsOf(childrenOf(tree, null))).toEqual(["pertama", "kedua"]);
    expect(idsOf(childrenOf(tree, "pertama"))).toEqual(["anak"]);
    expect(childrenOf(tree, "kedua")).toEqual([]);
  });

  it("mengurutkan per kode karakter, bukan aturan bahasa (huruf besar sebelum huruf kecil)", () => {
    const tree = buildTree([
      makePage("kecil", { position: "a0" }),
      makePage("besar", { position: "Zz" }),
    ]);
    expect(idsOf(childrenOf(tree, null))).toEqual(["besar", "kecil"]);
  });

  it("posisi kembar diurutkan menurut ID supaya sama di semua client", () => {
    const x = makePage("x", { position: "a0" });
    const y = makePage("y", { position: "a0" });
    expect(comparePages(x, y)).toBeLessThan(0);
    expect(idsOf(childrenOf(buildTree([y, x]), null))).toEqual(["x", "y"]);
  });

  it("halaman yang induknya tidak ada di daftar ditaruh di akar, tidak hilang", () => {
    const tree = buildTree([makePage("yatim", { parentId: "tidak-ada" })]);
    expect(idsOf(childrenOf(tree, null))).toEqual(["yatim"]);
  });
});

describe("flattenTree", () => {
  it("hanya menampilkan anak dari halaman yang terbuka", () => {
    const tree = buildTree(pagesFrom(SAMPLE));
    expect(outline(flattenTree(tree, {}))).toEqual(["a", "b", "c"]);
    expect(outline(flattenTree(tree, { a: true }))).toEqual(["a", "  a1", "  a2", "b", "c"]);
    expect(outline(flattenTree(tree, allOpen))).toEqual([
      "a",
      "  a1",
      "    a1x",
      "  a2",
      "b",
      "c",
      "  c1",
    ]);
  });

  it("menandai halaman yang punya anak dan yang sedang terbuka", () => {
    const rows = flattenTree(buildTree(pagesFrom(SAMPLE)), { a: true, b: true });
    const byId = Object.fromEntries(rows.map((row) => [row.page.id, row]));
    expect(byId.a).toMatchObject({ hasChildren: true, expanded: true });
    expect(byId.a1).toMatchObject({ hasChildren: true, expanded: false });
    // "b" tersimpan sebagai terbuka tetapi tidak punya anak.
    expect(byId.b).toMatchObject({ hasChildren: false, expanded: false });
  });

  it("tetap cepat dan benar untuk tree yang sangat dalam", () => {
    const pages = Array.from({ length: 5000 }, (_, index) =>
      makePage(`p${index}`, { parentId: index === 0 ? null : `p${index - 1}` }),
    );
    const expanded = Object.fromEntries(pages.map((page) => [page.id, true]));
    const rows = flattenTree(buildTree(pages), expanded);
    expect(rows).toHaveLength(5000);
    expect(rows.at(-1)?.depth).toBe(4999);
  });
});

describe("ancestorsOf dan subtreeIds", () => {
  const tree = buildTree(pagesFrom(SAMPLE));

  it("leluhur diurutkan dari akar ke induk langsung", () => {
    expect(idsOf(ancestorsOf(tree, "a1x"))).toEqual(["a", "a1"]);
    expect(ancestorsOf(tree, "b")).toEqual([]);
    expect(ancestorsOf(tree, "tidak-ada")).toEqual([]);
  });

  it("subtree berisi halaman itu dan seluruh turunannya", () => {
    expect(subtreeIds(tree, "a").sort()).toEqual(["a", "a1", "a1x", "a2"]);
    expect(subtreeIds(tree, "b")).toEqual(["b"]);
  });

  it("tidak berputar tanpa henti pada data bersiklus", () => {
    const cyclic = buildTree([makePage("x", { parentId: "y" }), makePage("y", { parentId: "x" })]);
    expect(ancestorsOf(cyclic, "x").length).toBeLessThanOrEqual(1);
    expect(subtreeIds(cyclic, "x").sort()).toEqual(["x", "y"]);
  });
});

describe("posisi", () => {
  it("posisi baru selalu berada di antara kedua tetangganya", () => {
    const middle = positionBetween("a0", "a1");
    expect("a0" < middle && middle < "a1").toBe(true);
    expect(positionBetween(null, "a0") < "a0").toBe(true);
    expect(positionBetween("a0", null) > "a0").toBe(true);
  });

  it("daftar kosong mendapat posisi awal yang sah", () => {
    expect(positionAtEnd([])).toBe(positionBetween(null, null));
  });

  it("menyisipkan di indeks mana pun menjaga urutan", () => {
    const siblings = [{ position: "a0" }, { position: "a1" }, { position: "a2" }];
    for (let index = 0; index <= siblings.length; index++) {
      const inserted = positionAtIndex(siblings, index);
      const order = [...siblings.map((s) => s.position), inserted].sort();
      expect(order.indexOf(inserted)).toBe(index);
    }
  });

  it("seribu sisipan beruntun di tempat yang sama tetap menghasilkan urutan yang benar", () => {
    const positions = ["a0", "a1"];
    for (let i = 0; i < 1000; i++) {
      positions.splice(1, 0, positionBetween(positions[0] as string, positions[1] as string));
    }
    expect([...positions].sort()).toEqual(positions);
    expect(new Set(positions).size).toBe(positions.length);
  });

  it("posisi kembar atau tidak sah tidak membuat aplikasi gagal", () => {
    expect(positionBetween("a0", "a0") > "a0").toBe(true);
    expect(() => positionBetween("bukan kunci!", null)).not.toThrow();
  });
});

describe("projectDrop", () => {
  const pages = pagesFrom(SAMPLE);
  const tree = buildTree(pages);
  const rows = flattenTree(tree, allOpen);
  // Baris: 0 a, 1 a1, 2 a1x, 3 a2, 4 b, 5 c, 6 c1
  const indexOf = (id: string) => rows.findIndex((row) => row.page.id === id);

  /** Urutan anak sebuah induk setelah hasil proyeksi diterapkan. */
  function childrenAfter(dragId: string, result: { parentId: string | null; position: string }) {
    const moved = pages.map((page) =>
      page.id === dragId ? { ...page, parentId: result.parentId, position: result.position } : page,
    );
    return idsOf(childrenOf(buildTree(moved), result.parentId));
  }

  function drop(
    dragId: string,
    overId: string,
    zone: "before" | "inside" | "after",
    depthOffset = 0,
  ) {
    return projectDrop({ tree, rows, dragId, overIndex: indexOf(overId), zone, depthOffset });
  }

  it("menyisipkan sebelum sebuah sibling di akar", () => {
    const result = drop("c", "b", "before");
    expect(result).toMatchObject({ parentId: null, depth: 0, kind: "line", noop: false });
    expect(childrenAfter("c", result as NonNullable<typeof result>)).toEqual(["a", "c", "b"]);
  });

  it("menjatuhkan ke tengah baris menjadikannya anak terakhir halaman itu", () => {
    const result = drop("b", "a", "inside");
    expect(result).toMatchObject({ parentId: "a", depth: 1, kind: "inside", noop: false });
    expect(childrenAfter("b", result as NonNullable<typeof result>)).toEqual(["a1", "a2", "b"]);
  });

  it("di bawah halaman yang terbuka, halaman menjadi anak pertamanya", () => {
    const result = drop("b", "a", "after");
    expect(result).toMatchObject({ parentId: "a", depth: 1 });
    expect(childrenAfter("b", result as NonNullable<typeof result>)).toEqual(["b", "a1", "a2"]);
  });

  it("di bawah anak terakhir, tetap di dalam induk yang sama jika diseret lurus", () => {
    // "a1x" (kedalaman 2) dijatuhkan setelah "a2" (kedalaman 1): paling dalam yang boleh = 1.
    const result = drop("a1x", "a2", "after");
    expect(result).toMatchObject({ parentId: "a", depth: 1 });
    expect(childrenAfter("a1x", result as NonNullable<typeof result>)).toEqual(["a1", "a2", "a1x"]);
  });

  it("menyeret ke kiri mengeluarkan halaman dari induknya", () => {
    const result = drop("a1x", "a2", "after", -5);
    expect(result).toMatchObject({ parentId: null, depth: 0 });
    expect(childrenAfter("a1x", result as NonNullable<typeof result>)).toEqual([
      "a",
      "a1x",
      "b",
      "c",
    ]);
  });

  it("menyeret ke kanan tidak bisa lebih dalam dari anak baris di atasnya", () => {
    // Di bawah "b" (tertutup, tanpa anak) kedalaman paling dalam = kedalaman "b" sendiri.
    const result = drop("c1", "b", "after", 9);
    expect(result).toMatchObject({ parentId: null, depth: 0 });
  });

  it("menolak dijatuhkan ke dirinya sendiri atau ke turunannya", () => {
    expect(drop("a", "a", "inside")).toBeNull();
    expect(drop("a", "a1", "before")).toBeNull();
    expect(drop("a", "a1x", "inside")).toBeNull();
  });

  it("mengenali tempat yang sama dengan letak sekarang (tidak perlu dikirim)", () => {
    expect(drop("b", "c", "before")?.noop).toBe(true);
    expect(drop("b", "a2", "after", -1)?.noop).toBe(true);
    expect(drop("a2", "a", "inside")?.noop).toBe(true);
    expect(drop("b", "a", "before")?.noop).toBe(false);
  });

  it("area di bawah baris terakhir berarti paling akhir", () => {
    const result = projectDrop({
      tree,
      rows,
      dragId: "a",
      overIndex: rows.length,
      zone: "before",
      depthOffset: 0,
    });
    expect(result).toMatchObject({ parentId: null, depth: 0, gap: rows.length });
    expect(childrenAfter("a", result as NonNullable<typeof result>)).toEqual(["b", "c", "a"]);
  });

  it("garis penanda berada di celah yang ditunjuk pada daftar asli", () => {
    expect(drop("c", "b", "before")?.gap).toBe(indexOf("b"));
    expect(drop("c", "b", "after")?.gap).toBe(indexOf("b") + 1);
    expect(drop("b", "a", "inside")?.gap).toBe(indexOf("a"));
  });

  it("halaman satu-satunya anak bisa dikembalikan ke induknya", () => {
    // "c1" adalah satu-satunya anak "c"; dijatuhkan tepat di bawah "c" tetap menjadi anaknya.
    const result = drop("c1", "c", "after");
    expect(result).toMatchObject({ parentId: "c", depth: 1, noop: true });
  });
});
