import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import * as Y from "yjs";
import { DOCUMENT_FRAGMENT } from "@/features/editor/constants";
import { api } from "@/lib/api/client";
import { env } from "@/lib/env";

/** Jeda terlama antar-percobaan menyambung ulang, sama dengan editor anggota. */
const RECONNECT_MAX_DELAY_MS = 5000;

export type ShareSession = {
  doc: Y.Doc;
  fragment: Y.XmlFragment;
  /** Selesai saat isi pertama dari server sudah diterima. */
  synced: Promise<void>;
  destroy: () => void;
};

/**
 * Sesi baca-saja untuk tampilan link view. Berbeda dari sesi anggota:
 * - tidak ada salinan lokal (IndexedDB), karena perangkatnya bukan milik anggota;
 * - tidak ada presence (`awareness: null`): pembuka link tidak tampil dan tidak melihat siapa
 *   pun (server juga menyaringnya);
 * - token collab diambil lewat link, memakai cookie akses link.
 *
 * `onAccessLost` dipanggil saat token tidak bisa diambil lagi (link dicabut atau dibuat
 * ulang, password diganti, atau akses perangkat habis), supaya halaman memeriksa ulang
 * keadaan link.
 */
export function createShareSession(
  shareToken: string,
  documentName: string,
  onAccessLost: () => void,
): ShareSession {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(DOCUMENT_FRAGMENT);
  const socket = new HocuspocusProviderWebsocket({
    url: env.collabUrl,
    maxDelay: RECONNECT_MAX_DELAY_MS,
  });
  let destroyed = false;

  const provider = new HocuspocusProvider({
    websocketProvider: socket,
    name: documentName,
    document: doc,
    awareness: null,
    token: async () => {
      const { data, response } = await api.GET("/api/share/{token}/collab-token", {
        params: { path: { token: shareToken } },
      });
      if (data) return data.token;
      if ((response.status === 401 || response.status === 404) && !destroyed) onAccessLost();
      throw new Error(`token link gagal diambil (${response.status})`);
    },
  });
  provider.attach();
  // Server menutup dokumen saat akses link berakhir (dicabut, password diganti, halaman
  // dihapus, atau 7 hari habis). Provider tidak menyambung ulang sendiri; halaman memeriksa
  // ulang keadaan link dan beralih ke form password atau pemberitahuan link tidak tersedia.
  provider.on("close", () => {
    if (!destroyed) onAccessLost();
  });

  const synced = new Promise<void>((resolve) => {
    if (provider.isSynced) resolve();
    provider.on("synced", () => resolve());
  });

  return {
    doc,
    fragment,
    synced,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      provider.destroy();
      socket.destroy();
      doc.destroy();
    },
  };
}
