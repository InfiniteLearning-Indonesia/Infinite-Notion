import { create } from "zustand";

/** Status penyimpanan dokumen yang ditampilkan di topbar. */
export type SyncStatus = "saved" | "saving" | "offline";

/** Orang lain yang sedang membuka dokumen yang sama. */
export type Collaborator = {
  id: string;
  name: string;
  image: string | null;
  color: string;
};

type PresenceState = {
  /** Halaman yang editornya sedang aktif; `null` jika tidak ada editor terpasang. */
  pageId: string | null;
  status: SyncStatus;
  collaborators: Collaborator[];
  /** Memindahkan fokus ke isi dokumen; `null` selama editor belum terpasang. */
  focusEditor: (() => void) | null;
  /** Fokus diminta sebelum editor siap; dipenuhi begitu editor terpasang. */
  focusRequested: boolean;
};

const initial: PresenceState = {
  pageId: null,
  status: "offline",
  collaborators: [],
  focusEditor: null,
  focusRequested: false,
};

/**
 * Jembatan kecil antara editor (dimuat belakangan sebagai chunk terpisah) dan bagian shell
 * yang menampilkan statusnya. Editor yang menulis; topbar dan judul halaman yang membaca.
 */
export const usePresenceStore = create<PresenceState>(() => initial);

export function resetPresence(pageId?: string): void {
  // Editor halaman lain mungkin sudah mengambil alih; jangan menimpa miliknya.
  if (pageId && usePresenceStore.getState().pageId !== pageId) return;
  usePresenceStore.setState(initial);
}

/**
 * Memindahkan fokus ke isi dokumen (Enter di judul halaman). Jika editor masih dimuat,
 * permintaannya diingat dan dipenuhi saat editor terpasang.
 */
export function requestEditorFocus(): void {
  const { focusEditor } = usePresenceStore.getState();
  if (focusEditor) focusEditor();
  else usePresenceStore.setState({ focusRequested: true });
}
