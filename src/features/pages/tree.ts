import type { Page } from "./types";

/**
 * Tree halaman yang disusun dari daftar flat dari server.
 * `children` berkunci ID induk; kunci `null` berisi halaman di akar. Tiap daftar sudah terurut.
 */
export type PageTree = {
  byId: ReadonlyMap<string, Page>;
  children: ReadonlyMap<string | null, readonly Page[]>;
};

/** Satu baris tree yang sedang terlihat (induknya terbuka semua). */
export type TreeRow = {
  page: Page;
  depth: number;
  hasChildren: boolean;
  expanded: boolean;
};

const NO_CHILDREN: readonly Page[] = [];

/**
 * Urutan sibling: `position` dibandingkan per kode karakter (bukan aturan bahasa), sama
 * seperti cara `fractional-indexing` membuatnya. Posisi kembar diputuskan dengan ID supaya
 * urutannya tetap sama di semua client.
 */
export function comparePages(a: Page, b: Page): number {
  if (a.position < b.position) return -1;
  if (a.position > b.position) return 1;
  if (a.id < b.id) return -1;
  return a.id > b.id ? 1 : 0;
}

export function buildTree(pages: readonly Page[]): PageTree {
  const byId = new Map<string, Page>();
  for (const page of pages) byId.set(page.id, page);

  const children = new Map<string | null, Page[]>();
  for (const page of pages) {
    // Halaman yang induknya tidak ada di daftar (misalnya event datang tidak berurutan)
    // ditaruh di akar supaya tidak hilang dari tampilan.
    const parentId = page.parentId !== null && byId.has(page.parentId) ? page.parentId : null;
    const siblings = children.get(parentId);
    if (siblings) siblings.push(page);
    else children.set(parentId, [page]);
  }
  for (const siblings of children.values()) siblings.sort(comparePages);

  return { byId, children };
}

export function childrenOf(tree: PageTree, parentId: string | null): readonly Page[] {
  return tree.children.get(parentId) ?? NO_CHILDREN;
}

/** Baris yang terlihat, dari atas ke bawah. Anak hanya ikut jika induknya ada di `expanded`. */
export function flattenTree(
  tree: PageTree,
  expanded: Readonly<Record<string, boolean | undefined>>,
): TreeRow[] {
  const rows: TreeRow[] = [];
  // Iteratif, supaya tree yang sangat dalam tidak menghabiskan call stack.
  const stack: { page: Page; depth: number }[] = [];
  const roots = childrenOf(tree, null);
  for (let i = roots.length - 1; i >= 0; i--) stack.push({ page: roots[i] as Page, depth: 0 });

  for (let item = stack.pop(); item; item = stack.pop()) {
    const kids = childrenOf(tree, item.page.id);
    const isExpanded = kids.length > 0 && expanded[item.page.id] === true;
    rows.push({
      page: item.page,
      depth: item.depth,
      hasChildren: kids.length > 0,
      expanded: isExpanded,
    });
    if (isExpanded) {
      for (let i = kids.length - 1; i >= 0; i--) {
        stack.push({ page: kids[i] as Page, depth: item.depth + 1 });
      }
    }
  }
  return rows;
}

/** Leluhur halaman dari akar sampai induk langsungnya. Kosong untuk halaman di akar. */
export function ancestorsOf(tree: PageTree, pageId: string): Page[] {
  const chain: Page[] = [];
  const seen = new Set<string>([pageId]);
  let current = tree.byId.get(pageId);
  while (current?.parentId) {
    const parent = tree.byId.get(current.parentId);
    // `seen` berjaga terhadap data bersiklus, yang seharusnya tidak pernah dikirim server.
    if (!parent || seen.has(parent.id)) break;
    seen.add(parent.id);
    chain.unshift(parent);
    current = parent;
  }
  return chain;
}

/** ID halaman itu sendiri beserta seluruh turunannya. */
export function subtreeIds(tree: PageTree, pageId: string): string[] {
  const ids: string[] = [];
  const stack = [pageId];
  const seen = new Set<string>();
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    if (seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
    for (const child of childrenOf(tree, id)) stack.push(child.id);
  }
  return ids;
}
