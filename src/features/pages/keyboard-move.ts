import type { MoveTarget } from "./actions";
import { positionAtEnd, positionAtIndex, positionBetween } from "./position";
import { childrenOf, type PageTree } from "./tree";

/** Arah pemindahan halaman lewat keyboard di sidebar (Alt + tombol panah). */
export type KeyboardMove = "up" | "down" | "indent" | "outdent";

/**
 * Tujuan pemindahan halaman lewat keyboard, padanan drag-and-drop untuk yang tidak memakai
 * mouse:
 * - `up` / `down`: bertukar tempat dengan saudara di atas atau di bawahnya;
 * - `indent`: menjadi anak terakhir dari saudara di atasnya;
 * - `outdent`: keluar dari induknya dan menjadi saudara tepat di bawah induk itu.
 *
 * `null` berarti tidak ada tempat untuk pindah ke arah itu (misalnya sudah paling atas).
 */
export function keyboardMoveTarget(
  tree: PageTree,
  pageId: string,
  direction: KeyboardMove,
): MoveTarget | null {
  const page = tree.byId.get(pageId);
  if (!page) return null;
  // `buildTree` menaruh halaman yang induknya tidak dikenal di akar; ikuti susunan itu.
  const parentId = page.parentId !== null && tree.byId.has(page.parentId) ? page.parentId : null;
  const siblings = childrenOf(tree, parentId);
  const index = siblings.findIndex((sibling) => sibling.id === pageId);
  if (index < 0) return null;
  const others = siblings.filter((sibling) => sibling.id !== pageId);

  switch (direction) {
    case "up":
      if (index === 0) return null;
      return { parentId, position: positionAtIndex(others, index - 1) };
    case "down":
      if (index === siblings.length - 1) return null;
      return { parentId, position: positionAtIndex(others, index + 1) };
    case "indent": {
      const previous = siblings[index - 1];
      if (!previous) return null;
      return { parentId: previous.id, position: positionAtEnd(childrenOf(tree, previous.id)) };
    }
    case "outdent": {
      const parent = parentId ? tree.byId.get(parentId) : undefined;
      if (!parent) return null;
      const grandParentId =
        parent.parentId !== null && tree.byId.has(parent.parentId) ? parent.parentId : null;
      const parentSiblings = childrenOf(tree, grandParentId);
      const after = parentSiblings[parentSiblings.findIndex((s) => s.id === parent.id) + 1];
      return {
        parentId: grandParentId,
        position: positionBetween(parent.position, after?.position ?? null),
      };
    }
  }
}
