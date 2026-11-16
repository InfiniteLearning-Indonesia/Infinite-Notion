import { withCollaboration } from "@blocknote/core/yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import "@/features/editor/editor.css";
import { type MouseEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { idDictionary } from "@/features/editor/dictionary";
import { cursorColor } from "@/features/editor/palette";
import { resolveSharedFileUrl } from "@/features/files/file-url";
import { useIsDark } from "@/features/theme/theme";
import { createShareSession, type ShareSession } from "./share-session";
import { shareStrings } from "./strings";

export type ShareViewerProps = {
  shareToken: string;
  documentName: string;
  /** Akses lewat link berakhir di tengah jalan (dicabut, password diganti, habis). */
  onAccessLost: () => void;
};

/** Lama menunggu isi dari server sebelum pesan "belum bisa dimuat" ditampilkan. */
const SLOW_LOAD_MS = 8000;

function ReadOnlyDocument({ session, shareToken }: { session: ShareSession; shareToken: string }) {
  const isDark = useIsDark();
  const editor = useCreateBlockNote(
    withCollaboration({
      dictionary: idDictionary,
      domAttributes: {
        editor: { "aria-label": shareStrings.contentLabel, "aria-readonly": "true" },
      },
      // Tanpa provider: tidak ada cursor maupun presence di tampilan link view.
      collaboration: {
        fragment: session.fragment,
        user: { name: shareStrings.readOnly, color: cursorColor("link-view") },
      },
      // Berkas di halaman ini dibuka lewat jalur link, bukan sesi anggota.
      resolveFileUrl: async (url: string) => resolveSharedFileUrl(url, shareToken),
    }),
    [session, shareToken],
  );

  /**
   * Tautan ke halaman lain di aplikasi ini tidak bisa dibuka lewat link (aksesnya hanya untuk
   * halaman ini); tautan ke situs lain dibuka di tab baru tanpa membawa alamat link.
   */
  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    const anchor = (event.target as Element).closest?.("a[href]");
    if (!(anchor instanceof HTMLAnchorElement)) return;
    event.preventDefault();
    event.stopPropagation();
    const url = new URL(anchor.href, window.location.href);
    if (url.origin === window.location.origin) {
      toast(shareStrings.internalLink);
      return;
    }
    window.open(url.href, "_blank", "noopener,noreferrer");
  }

  return (
    // Hanya mencegat klik tautan di dalam isi halaman; Enter pada tautan juga menghasilkan klik.
    <div onClickCapture={onClickCapture} data-share-viewer="">
      <BlockNoteView
        editor={editor}
        editable={false}
        theme={isDark ? "dark" : "light"}
        formattingToolbar={false}
        linkToolbar={false}
        slashMenu={false}
        sideMenu={false}
        filePanel={false}
        tableHandles={false}
        emojiPicker={false}
      />
    </div>
  );
}

/**
 * Isi halaman yang dibagikan, hanya-baca dan selalu terbaru (perubahan anggota tampil live).
 * Dimuat sebagai chunk terpisah, sama seperti editor anggota.
 */
export default function ShareViewer({ shareToken, documentName, onAccessLost }: ShareViewerProps) {
  const [session, setSession] = useState<ShareSession | null>(null);
  const [synced, setSynced] = useState(false);
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const created = createShareSession(shareToken, documentName, onAccessLost);
    let active = true;
    setSession(created);
    setSynced(false);
    setSlow(false);
    void created.synced.then(() => {
      if (active) setSynced(true);
    });
    const timer = setTimeout(() => {
      if (active) setSlow(true);
    }, SLOW_LOAD_MS);
    return () => {
      active = false;
      clearTimeout(timer);
      setSession(null);
      setTimeout(() => created.destroy(), 0);
    };
  }, [shareToken, documentName, onAccessLost]);

  if (!session || !synced) {
    return (
      <div className="min-h-40" role="status" aria-label={shareStrings.contentLoading}>
        {slow ? <p className="text-muted-foreground">{shareStrings.contentFailed}</p> : null}
      </div>
    );
  }
  return <ReadOnlyDocument key={session.doc.guid} session={session} shareToken={shareToken} />;
}
