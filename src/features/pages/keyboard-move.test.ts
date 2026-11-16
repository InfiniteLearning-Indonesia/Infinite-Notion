import { describe, expect, it } from "vitest";
import { type KeyboardMove, keyboardMoveTarget } from "./keyboard-move";
import { pagesFrom } from "./testing";
import { buildTree, childrenOf, flattenTree } from "./tree";
import type { Page } from "./types";

const outline = `
  a
    a1
    a2
    a3
  b
  c
`;

/** Menerapkan pemindahan lalu menggambar ulang tree, supaya hasilnya mudah dibaca. */
function treeAfter(pageId: string, direction: KeyboardMove, source = outline): string | null {
  const pages = pagesFrom(source);
  const target = keyboardMoveTarget(buildTree(pages), pageId, direction);
  if (!target) return null;
  const moved = pages.map((page): Page => (page.id === pageId ? { ...page, ...target } : page));
  const tree = buildTree(moved);
  const expanded = Object.fromEntries(moved.map((page) => [page.id, true]));
  return flattenTree(tree, expanded)
    .map((row) => `${"  ".repeat(row.depth)}${row.page.id}`)
    .join("\n");
}

const drawn = (text: string) =>
  text
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => line.slice(4))
    .join("\n");

describe("keyboardMoveTarget", () => {
  it("up: bertukar dengan saudara di atasnya", () => {
    expect(treeAfter("a2", "up")).toBe(
      drawn(`
    a
      a2
      a1
      a3
    b
    c`),
    );
  });

  it("down: bertukar dengan saudara di bawahnya", () => {
    expect(treeAfter("a2", "down")).toBe(
      drawn(`
    a
      a1
      a3
      a2
    b
    c`),
    );
  });

  it("di akar, urutan antar-halaman akar yang berubah", () => {
    expect(treeAfter("c", "up")).toBe(
      drawn(`
    a
      a1
      a2
      a3
    c
    b`),
    );
  });

  it("indent: menjadi anak terakhir dari saudara di atasnya", () => {
    expect(treeAfter("b", "indent")).toBe(
      drawn(`
    a
      a1
      a2
      a3
      b
    c`),
    );
  });

  it("outdent: keluar dari induk dan berada tepat di bawah induk itu", () => {
    expect(treeAfter("a2", "outdent")).toBe(
      drawn(`
    a
      a1
      a3
    a2
    b
    c`),
    );
  });

  it.each([
    ["a1", "up"],
    ["a3", "down"],
    ["a", "up"],
    ["c", "down"],
    ["a", "indent"],
    ["a1", "indent"],
    ["a", "outdent"],
    ["tidak-ada", "up"],
  ] as const)("%s ke arah %s tidak punya tujuan", (pageId, direction) => {
    expect(treeAfter(pageId, direction)).toBeNull();
  });

  it("posisi baru selalu berada di antara tetangganya", () => {
    const pages = pagesFrom(outline);
    const tree = buildTree(pages);
    const target = keyboardMoveTarget(tree, "a3", "up");
    const [a1, a2] = childrenOf(tree, "a") as [Page, Page];
    expect(target && target.position > a1.position && target.position < a2.position).toBe(true);
  });
});
