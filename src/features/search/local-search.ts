import type { PageTree } from "@/features/pages/tree";
import { ancestorsOf } from "@/features/pages/tree";
import type { Page } from "@/features/pages/types";
import type { components } from "@/lib/api/schema";

export type SnippetSegment = { text: string; match: boolean };
export type ServerResult = components["schemas"]["SearchResult"];

/** Satu baris hasil pencarian yang ditampilkan. */
export type SearchItem = {
  id: string;
  title: string;
  icon: string | null;
  /** Judul halaman-halaman induknya, dari akar. Kosong untuk halaman di akar. */
  path: string[];
  snippet: SnippetSegment[] | null;
};

/** Huruf kecil tanpa tanda diakritik, supaya "cafe" menemukan "Café". */
export function normalize(text: string): string {
  return text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

const terms = (query: string) => normalize(query).split(/\s+/).filter(Boolean);

/**
 * Peringkat kecocokan judul terhadap kueri: 0 = judul diawali kueri, 1 = ada kata yang
 * diawali kata pertama kueri, 2 = hanya mengandung. `null` = tidak cocok (ada kata kueri
 * yang tidak muncul di judul).
 */
export function titleRank(title: string, query: string): number | null {
  const words = terms(query);
  if (words.length === 0) return null;
  const haystack = normalize(title);
  if (!words.every((word) => haystack.includes(word))) return null;
  if (haystack.startsWith(normalize(query).trim())) return 0;
  const first = words[0] as string;
  return haystack.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(first)) ? 1 : 2;
}

/**
 * Halaman yang judulnya cocok dengan kueri, dicari di daftar halaman yang sudah ada di
 * perangkat. Hasilnya langsung ada di setiap ketikan, tanpa menunggu server.
 */
export function matchTitles(pages: readonly Page[], query: string, limit: number): Page[] {
  const ranked: { page: Page; rank: number }[] = [];
  for (const page of pages) {
    const rank = titleRank(page.title, query);
    if (rank !== null) ranked.push({ page, rank });
  }
  ranked.sort(
    (a, b) => a.rank - b.rank || Date.parse(b.page.updatedAt) - Date.parse(a.page.updatedAt),
  );
  return ranked.slice(0, limit).map((entry) => entry.page);
}

function pathOf(tree: PageTree, pageId: string, untitled: string): string[] {
  return ancestorsOf(tree, pageId).map((page) => page.title || untitled);
}

/**
 * Menggabungkan kecocokan judul dari perangkat dengan hasil server (yang juga mencari isi).
 *
 * Kecocokan lokal selalu di atas dan urutannya tidak berubah saat jawaban server datang;
 * hasil server yang belum ada hanya menambah baris di bawahnya. Dengan begitu daftar tidak
 * melompat di bawah kursor selagi user mengetik.
 */
export function mergeResults(input: {
  tree: PageTree;
  local: readonly Page[];
  server: readonly ServerResult[];
  untitled: string;
  limit: number;
}): SearchItem[] {
  const { tree, local, server, untitled, limit } = input;
  const snippets = new Map(server.map((result) => [result.id, result.snippet]));
  const items: SearchItem[] = [];
  const seen = new Set<string>();

  for (const page of local) {
    seen.add(page.id);
    items.push({
      id: page.id,
      title: page.title,
      icon: page.icon,
      path: pathOf(tree, page.id, untitled),
      snippet: snippets.get(page.id) ?? null,
    });
  }
  for (const result of server) {
    if (seen.has(result.id)) continue;
    // Halaman yang sudah tidak ada di daftar (baru saja dihapus) tidak ditampilkan.
    const page = tree.byId.get(result.id);
    if (!page) continue;
    items.push({
      id: page.id,
      title: page.title,
      icon: page.icon,
      path: pathOf(tree, page.id, untitled),
      snippet: result.snippet,
    });
  }
  return items.slice(0, limit);
}

/**
 * Halaman untuk ditampilkan saat kotak pencarian masih kosong: yang terakhir dibuka di
 * perangkat ini, lalu dilengkapi yang terakhir diubah.
 */
export function recentItems(input: {
  tree: PageTree;
  pages: readonly Page[];
  recentIds: readonly string[];
  untitled: string;
  limit: number;
}): SearchItem[] {
  const { tree, pages, recentIds, untitled, limit } = input;
  const picked: Page[] = [];
  const seen = new Set<string>();
  for (const id of recentIds) {
    const page = tree.byId.get(id);
    if (page && !seen.has(id)) {
      seen.add(id);
      picked.push(page);
    }
  }
  if (picked.length < limit) {
    const byUpdated = [...pages].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
    for (const page of byUpdated) {
      if (picked.length >= limit) break;
      if (!seen.has(page.id)) picked.push(page);
    }
  }
  return picked.slice(0, limit).map((page) => ({
    id: page.id,
    title: page.title,
    icon: page.icon,
    path: pathOf(tree, page.id, untitled),
    snippet: null,
  }));
}
