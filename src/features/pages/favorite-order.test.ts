import { describe, expect, it } from "vitest";
import {
  type FavoriteTarget,
  favoriteDropTarget,
  favoriteGapAt,
  favoriteKeyboardTarget,
} from "./favorite-order";

/** Menerapkan tujuan pada daftar, seperti yang dilakukan `reorderFavorite`. */
function apply(list: readonly string[], id: string, target: FavoriteTarget | null): string[] {
  if (!target) throw new Error("tidak ada tujuan");
  const others = list.filter((each) => each !== id);
  const at = target.beforeId === null ? others.length : others.indexOf(target.beforeId);
  return [...others.slice(0, at), id, ...others.slice(at)];
}

describe("favoriteDropTarget", () => {
  const list = ["a", "b", "c", "d"];

  it("menjatuhkan di atas atau di bawah dirinya sendiri tidak mengubah apa pun", () => {
    expect(favoriteDropTarget(list, "b", 1)).toBeNull();
    expect(favoriteDropTarget(list, "b", 2)).toBeNull();
  });

  it("memindah ke atas", () => {
    expect(apply(list, "c", favoriteDropTarget(list, "c", 0))).toEqual(["c", "a", "b", "d"]);
    expect(apply(list, "d", favoriteDropTarget(list, "d", 1))).toEqual(["a", "d", "b", "c"]);
  });

  it("memindah ke bawah, termasuk ke paling akhir", () => {
    expect(apply(list, "a", favoriteDropTarget(list, "a", 2))).toEqual(["b", "a", "c", "d"]);
    expect(favoriteDropTarget(list, "a", 4)).toEqual({ beforeId: null });
    expect(apply(list, "a", favoriteDropTarget(list, "a", 4))).toEqual(["b", "c", "d", "a"]);
  });

  it("favorit yang tidak tampil tidak bisa dipindah", () => {
    expect(favoriteDropTarget(list, "x", 0)).toBeNull();
  });
});

describe("favoriteGapAt", () => {
  it("memilih tepi baris yang terdekat dan dibatasi ke ujung daftar", () => {
    expect(favoriteGapAt(0.2, 3)).toBe(0);
    expect(favoriteGapAt(0.6, 3)).toBe(1);
    expect(favoriteGapAt(-2, 3)).toBe(0);
    expect(favoriteGapAt(9, 3)).toBe(3);
  });
});

describe("favoriteKeyboardTarget", () => {
  const list = ["a", "b", "c"];

  it("naik dan turun satu langkah", () => {
    expect(apply(list, "b", favoriteKeyboardTarget(list, "b", "up"))).toEqual(["b", "a", "c"]);
    expect(apply(list, "b", favoriteKeyboardTarget(list, "b", "down"))).toEqual(["a", "c", "b"]);
    expect(apply(list, "a", favoriteKeyboardTarget(list, "a", "down"))).toEqual(["b", "a", "c"]);
  });

  it("berhenti di ujung", () => {
    expect(favoriteKeyboardTarget(list, "a", "up")).toBeNull();
    expect(favoriteKeyboardTarget(list, "c", "down")).toBeNull();
  });
});
