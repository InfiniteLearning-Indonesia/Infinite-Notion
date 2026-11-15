import { positionAtEnd, positionAtIndex } from "./position";
import { childrenOf, type PageTree, subtreeIds, type TreeRow } from "./tree";

/** Bagian baris yang ditunjuk pointer: seperempat atas, tengah, atau seperempat bawah. */
export type DropZone = "before" | "inside" | "after";

export type DropProjection = {
  parentId: string | null;
  position: string;
  /** Kedalaman hasil; menentukan indentasi garis penanda. */
  depth: number;
  /** `line` = disisipkan di antara dua baris; `inside` = dijatuhkan ke dalam sebuah halaman. */
  kind: "line" | "inside";
  /** Indeks celah pada daftar baris asli tempat garis digambar (0 = di atas baris pertama). */
  gap: number;
  /** Benar jika hasilnya sama dengan letak halaman sekarang; tidak perlu dikirim ke server. */
  noop: boolean;
};

export type ProjectDropInput = {
  tree: PageTree;
  /** Baris tree yang sedang terlihat, termasuk halaman yang sedang diseret. */
  rows: readonly TreeRow[];
  dragId: string;
  /** Indeks baris yang ditunjuk pointer. Boleh `rows.length` untuk area di bawah baris terakhir. */
  overIndex: number;
  zone: DropZone;
  /** Geseran horizontal sejak mulai menyeret, dalam satuan tingkat indentasi. */
  depthOffset: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Menentukan ke mana halaman akan pindah jika dilepas sekarang. Mengembalikan `null` jika
 * tempat itu tidak sah (di dalam dirinya sendiri atau turunannya).
 *
 * Aturan kedalaman mengikuti pola tree drag-and-drop yang umum: di sebuah celah, halaman
 * boleh sedalam "anak dari baris di atasnya" (jika baris itu terbuka) sampai sedangkal baris
 * di bawahnya. Geseran horizontal memilih di antara rentang itu, sehingga halaman bisa
 * dikeluarkan dari induknya dengan menyeret ke kiri.
 */
export function projectDrop(input: ProjectDropInput): DropProjection | null {
  const { tree, rows, dragId, zone } = input;
  const dragged = tree.byId.get(dragId);
  if (!dragged) return null;

  const moving = new Set(subtreeIds(tree, dragId));
  const overIndex = clamp(input.overIndex, 0, rows.length);
  const overRow = rows[overIndex];
  if (overRow && moving.has(overRow.page.id)) return null;

  const siblingsOf = (parentId: string | null) =>
    childrenOf(tree, parentId).filter((page) => page.id !== dragId);
  const draggedDepth = rows.find((row) => row.page.id === dragId)?.depth ?? 0;

  /** Letak sekarang = hasil? Dibandingkan lewat tetangga, bukan nilai posisi. */
  const isNoop = (parentId: string | null, index: number) => {
    if (dragged.parentId !== parentId) return false;
    const current = childrenOf(tree, parentId).findIndex((page) => page.id === dragId);
    return current === index;
  };

  if (zone === "inside" && overRow) {
    const parentId = overRow.page.id;
    const siblings = siblingsOf(parentId);
    return {
      parentId,
      position: positionAtEnd(siblings),
      depth: overRow.depth + 1,
      kind: "inside",
      gap: overIndex,
      noop: isNoop(parentId, siblings.length),
    };
  }

  // Celah pada daftar asli, lalu dipetakan ke daftar tanpa halaman yang sedang diseret.
  const gap = zone === "after" && overRow ? overIndex + 1 : overIndex;
  const kept = rows.filter((row) => !moving.has(row.page.id));
  const keptGap = rows.slice(0, gap).filter((row) => !moving.has(row.page.id)).length;
  const prev = kept[keptGap - 1];
  const next = kept[keptGap];

  const maxDepth = prev ? (prev.expanded ? prev.depth + 1 : prev.depth) : 0;
  const minDepth = Math.min(next ? next.depth : 0, maxDepth);
  const depth = clamp(draggedDepth + input.depthOffset, minDepth, maxDepth);

  // Induk = baris terdekat di atas celah yang kedalamannya tepat satu tingkat di atas.
  let parentId: string | null = null;
  // Sibling tepat sebelum tempat sisip = baris terdekat di atas celah pada kedalaman yang sama.
  let previousSiblingId: string | null = null;
  for (let i = keptGap - 1; i >= 0; i--) {
    const row = kept[i] as TreeRow;
    if (row.depth === depth && previousSiblingId === null) previousSiblingId = row.page.id;
    if (row.depth < depth) {
      parentId = row.page.id;
      break;
    }
  }

  const siblings = siblingsOf(parentId);
  const index =
    previousSiblingId === null
      ? 0
      : siblings.findIndex((page) => page.id === previousSiblingId) + 1;

  return {
    parentId,
    position: positionAtIndex(siblings, index),
    depth,
    kind: "line",
    gap,
    noop: isNoop(parentId, index),
  };
}
