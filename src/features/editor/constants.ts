// Nilai yang harus sama dengan backend (`backend/src/lib/collab.ts`).

/** Nama fragment Yjs tempat BlockNote menyimpan isi dokumen. */
export const DOCUMENT_FRAGMENT = "document-store";

/** Nama dokumen di server collab untuk sebuah halaman. */
export function documentNameOf(pageId: string): string {
  return `page.${pageId}`;
}

/** Awalan nama database IndexedDB tempat salinan lokal dokumen disimpan. */
export const LOCAL_DOCUMENT_PREFIX = "infinite-notion:doc:";

export function localDocumentName(pageId: string): string {
  return `${LOCAL_DOCUMENT_PREFIX}${pageId}`;
}

/**
 * Menghapus semua salinan lokal dokumen dari perangkat ini. Dipanggil saat keluar, supaya
 * isi halaman tidak tertinggal di browser yang dipakai bergantian.
 */
export async function clearLocalDocuments(): Promise<void> {
  // `indexedDB.databases()` belum ada di semua browser; tanpa itu tidak ada yang dihapus.
  if (typeof indexedDB === "undefined" || typeof indexedDB.databases !== "function") return;
  try {
    const databases = await indexedDB.databases();
    for (const { name } of databases) {
      if (name?.startsWith(LOCAL_DOCUMENT_PREFIX)) indexedDB.deleteDatabase(name);
    }
  } catch {
    // Gagal membersihkan cache tidak boleh menghalangi logout.
  }
}
