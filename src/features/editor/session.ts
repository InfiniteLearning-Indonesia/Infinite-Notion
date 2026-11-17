import { HocuspocusProvider, HocuspocusProviderWebsocket } from "@hocuspocus/provider";
import { IndexeddbPersistence } from "y-indexeddb";
import * as Y from "yjs";
import { api } from "@/lib/api/client";
import { toApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { DOCUMENT_FRAGMENT, documentNameOf, localDocumentName } from "./constants";
import type { Collaborator, SyncStatus } from "./presence-store";

/** Lama menunggu server sebelum editor ditampilkan apa adanya (dokumen yang belum ada di cache). */
const SERVER_WAIT_MS = 1500;
/**
 * Jeda terlama antar-percobaan menyambung ulang. Bawaan provider 30 detik; dibuat pendek
 * supaya perubahan yang ditulis saat offline cepat terkirim begitu jaringan kembali.
 */
const RECONNECT_MAX_DELAY_MS = 5000;
/** Jeda sebelum mencoba masuk lagi setelah token ditolak atau gagal diambil. */
const AUTH_RETRY_MS = 5000;

export type SessionUser = { id: string; name: string; image: string | null; color: string };

export type EditorSession = {
  pageId: string;
  doc: Y.Doc;
  provider: HocuspocusProvider;
  fragment: Y.XmlFragment;
  /** Selesai saat isi layak ditampilkan (lihat `createEditorSession`). */
  ready: Promise<void>;
  onStatus: (listener: (status: SyncStatus) => void) => () => void;
  onCollaborators: (listener: (collaborators: Collaborator[]) => void) => () => void;
  destroy: () => void;
};

/** Token berumur pendek untuk membuka dokumen halaman ini di server collab. */
async function fetchCollabToken(pageId: string): Promise<string> {
  const { data, error, response } = await api.GET("/api/collab/token", {
    params: { query: { pageId } },
  });
  if (!data) throw toApiError(response, error);
  return data.token;
}

function isCollaborator(value: unknown): value is Collaborator {
  const profile = value as Partial<Collaborator> | null | undefined;
  return (
    typeof profile?.id === "string" &&
    typeof profile.name === "string" &&
    typeof profile.color === "string"
  );
}

/**
 * Satu sesi mengedit sebuah halaman: dokumen Yjs, salinan lokalnya di IndexedDB, dan
 * sambungan ke server collab.
 *
 * Isi ditampilkan dari salinan lokal tanpa menunggu jaringan. `ready` selesai begitu salinan
 * lokal terbaca dan salah satu ini benar: salinan lokal ada isinya, server sudah mengirim
 * isinya, atau server tidak menjawab dalam `SERVER_WAIT_MS`. Syarat terakhir membuat halaman
 * tetap bisa dibuka dan ditulis saat offline.
 *
 * Dokumen tidak pernah diisi konten awal dari sini: dua client yang sama-sama mengisi akan
 * menggandakan isinya saat digabung.
 */
export function createEditorSession(pageId: string, user: SessionUser): EditorSession {
  const doc = new Y.Doc();
  const fragment = doc.getXmlFragment(DOCUMENT_FRAGMENT);
  const persistence = new IndexeddbPersistence(localDocumentName(pageId), doc);
  const socket = new HocuspocusProviderWebsocket({
    url: env.collabUrl,
    maxDelay: RECONNECT_MAX_DELAY_MS,
  });
  const provider = new HocuspocusProvider({
    websocketProvider: socket,
    name: documentNameOf(pageId),
    document: doc,
    // Dipanggil setiap kali menyambung (ulang), jadi tokennya selalu baru.
    token: () => fetchCollabToken(pageId),
  });
  // Dengan soket buatan sendiri, provider harus dipasangkan secara eksplisit.
  provider.attach();

  let destroyed = false;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number) => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!destroyed) fn();
    }, ms);
    timers.add(timer);
    return timer;
  };

  // --- Kesiapan isi -----------------------------------------------------------------

  const ready = new Promise<void>((resolve) => {
    let localLoaded = false;
    const settle = () => {
      if (localLoaded && (fragment.length > 0 || provider.isSynced)) resolve();
    };
    provider.on("synced", settle);
    void persistence.whenSynced.then(() => {
      localLoaded = true;
      settle();
      later(resolve, SERVER_WAIT_MS);
    });
  });

  // --- Status simpan ----------------------------------------------------------------

  // Status di sini apa adanya dan seketika. Penghalusan tampilannya (supaya indikator tidak
  // berkedip di setiap ketikan) dilakukan komponen yang menampilkannya.
  const statusListeners = new Set<(status: SyncStatus) => void>();
  let connected = false;
  let status: SyncStatus = "offline";

  const publishStatus = () => {
    // "saved" = tersambung, sudah menerima isi dari server, dan tidak ada perubahan yang
    // masih menunggu diakui server.
    const next: SyncStatus = !connected
      ? "offline"
      : provider.hasUnsyncedChanges || !provider.isSynced
        ? "saving"
        : "saved";
    if (next === status) return;
    status = next;
    for (const listener of statusListeners) listener(status);
  };

  provider.on("status", ({ status }: { status: string }) => {
    connected = status === "connected";
    publishStatus();
  });
  provider.on("unsyncedChanges", publishStatus);
  // Server collab menutup dokumen saat akun ini dikeluarkan dari daftar akun. Provider tidak
  // menyambung ulang sendiri, jadi tanyakan ke API: jawabannya (403) memicu alur keluar.
  provider.on("close", ({ event }: { event?: { reason?: string } }) => {
    if (destroyed || event?.reason !== "account-access-ended") return;
    void fetchCollabToken(pageId).catch(() => {});
  });
  provider.on("synced", publishStatus);
  provider.on("authenticationFailed", () => {
    // Token gagal diambil (API tidak terjangkau) atau ditolak: anggap offline, lalu coba
    // lagi dari awal. Perubahan tetap aman di salinan lokal.
    connected = false;
    publishStatus();
    later(() => {
      socket.disconnect();
      void socket.connect();
    }, AUTH_RETRY_MS);
  });

  // --- Presence ---------------------------------------------------------------------

  const collaboratorListeners = new Set<(collaborators: Collaborator[]) => void>();
  const awareness = provider.awareness;
  provider.setAwarenessField("profile", {
    id: user.id,
    name: user.name,
    image: user.image,
    color: user.color,
  } satisfies Collaborator);

  const readCollaborators = (): Collaborator[] => {
    const seen = new Set<string>([user.id]);
    const list: Collaborator[] = [];
    for (const [clientId, state] of awareness?.getStates() ?? []) {
      if (clientId === doc.clientID) continue;
      const profile = (state as { profile?: unknown }).profile;
      // Orang yang sama di dua tab hanya dihitung sekali, dan diri sendiri tidak dihitung.
      if (!isCollaborator(profile) || seen.has(profile.id)) continue;
      seen.add(profile.id);
      list.push({
        id: profile.id,
        name: profile.name,
        image: typeof profile.image === "string" ? profile.image : null,
        color: profile.color,
      });
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  };
  let collaboratorsQueued = false;
  const publishCollaborators = () => {
    // Awareness bisa berubah di tengah render (BlockNote mengisi data cursor saat editor
    // dibuat). Pemberitahuan ditunda ke giliran berikutnya supaya tidak memicu setState saat
    // komponen lain sedang dirender, dan beberapa perubahan beruntun cukup dikabarkan sekali.
    if (collaboratorsQueued) return;
    collaboratorsQueued = true;
    queueMicrotask(() => {
      collaboratorsQueued = false;
      if (destroyed) return;
      const list = readCollaborators();
      for (const listener of collaboratorListeners) listener(list);
    });
  };
  awareness?.on("change", publishCollaborators);

  return {
    pageId,
    doc,
    provider,
    fragment,
    ready,
    onStatus(listener) {
      statusListeners.add(listener);
      listener(status);
      return () => statusListeners.delete(listener);
    },
    onCollaborators(listener) {
      collaboratorListeners.add(listener);
      listener(readCollaborators());
      return () => collaboratorListeners.delete(listener);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      statusListeners.clear();
      collaboratorListeners.clear();
      awareness?.off("change", publishCollaborators);
      provider.destroy();
      socket.destroy();
      void persistence.destroy();
      doc.destroy();
    },
  };
}
