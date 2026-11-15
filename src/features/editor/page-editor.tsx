import { withCollaboration } from "@blocknote/core/yjs";
import { useCreateBlockNote } from "@blocknote/react";
import { BlockNoteView } from "@blocknote/shadcn";
import "@blocknote/shadcn/style.css";
import "./editor.css";
import { useEffect, useState } from "react";
import { useIsDark } from "@/features/theme/theme";
import { idDictionary } from "./dictionary";
import { cursorColor } from "./palette";
import { resetPresence, usePresenceStore } from "./presence-store";
import { createEditorSession, type EditorSession } from "./session";
import { editorStrings } from "./strings";

export type PageEditorUser = { id: string; name: string; image: string | null };

/**
 * Cursor kolaborator dengan label nama yang selalu terlihat. Label bawaan BlockNote hanya
 * terbuka saat cursor di-hover; atribut `data-active` membuatnya selalu terbuka.
 */
function renderNamedCursor(user: { name: string; color: string }): HTMLElement {
  const base = document.createElement("span");
  base.classList.add("bn-collaboration-cursor__base");
  base.setAttribute("data-active", "");

  const caret = document.createElement("span");
  caret.setAttribute("contenteditable", "false");
  caret.classList.add("bn-collaboration-cursor__caret");
  caret.style.backgroundColor = user.color;

  const label = document.createElement("span");
  label.classList.add("bn-collaboration-cursor__label");
  label.style.backgroundColor = user.color;
  label.textContent = user.name;
  caret.append(label);

  // Karakter tanpa lebar di kedua sisi menjaga cursor tetap menempel pada teks di sekitarnya.
  base.append(document.createTextNode("⁠"), caret, document.createTextNode("⁠"));
  return base;
}

function EditorSurface({ session, user }: { session: EditorSession; user: PageEditorUser }) {
  const isDark = useIsDark();
  const editor = useCreateBlockNote(
    withCollaboration({
      dictionary: idDictionary,
      collaboration: {
        // BlockNote hanya butuh awareness dari provider (untuk cursor kolaborator).
        ...(session.provider.awareness
          ? { provider: { awareness: session.provider.awareness } }
          : {}),
        fragment: session.fragment,
        user: { name: user.name, color: cursorColor(user.id) },
        renderCursor: renderNamedCursor,
      },
    }),
    [session],
  );

  useEffect(() => {
    const focus = () => editor.focus();
    const requested = usePresenceStore.getState().focusRequested;
    usePresenceStore.setState({ focusEditor: focus, focusRequested: false });
    // Enter sudah ditekan di judul sebelum editor selesai dimuat.
    if (requested) focus();
    return () => usePresenceStore.setState({ focusEditor: null });
  }, [editor]);

  return <BlockNoteView editor={editor} theme={isDark ? "dark" : "light"} />;
}

/**
 * Editor isi halaman. Modul ini (beserta BlockNote dan Yjs) dimuat sebagai chunk terpisah;
 * lihat `lazy-editor.tsx`.
 */
export default function PageEditor({ pageId, user }: { pageId: string; user: PageEditorUser }) {
  const [session, setSession] = useState<EditorSession | null>(null);
  const [ready, setReady] = useState(false);
  const { id, name, image } = user;

  useEffect(() => {
    const created = createEditorSession(pageId, { id, name, image, color: cursorColor(id) });
    let active = true;
    setSession(created);
    setReady(false);
    void created.ready.then(() => {
      if (active) setReady(true);
    });

    usePresenceStore.setState({ pageId, status: "offline", collaborators: [] });
    const offStatus = created.onStatus((status) => {
      if (active) usePresenceStore.setState({ status });
    });
    const offCollaborators = created.onCollaborators((collaborators) => {
      if (active) usePresenceStore.setState({ collaborators });
    });

    return () => {
      active = false;
      offStatus();
      offCollaborators();
      resetPresence(pageId);
      setSession(null);
      // Ditunda satu giliran supaya editor sempat dilepas dulu dari dokumen yang masih utuh.
      setTimeout(() => created.destroy(), 0);
    };
  }, [pageId, id, name, image]);

  if (!session || !ready) {
    // Tanpa spinner: halaman yang pernah dibuka muncul dari salinan lokal dalam sekejap.
    return <div className="min-h-40" role="status" aria-label={editorStrings.loading} />;
  }

  return <EditorSurface key={session.doc.guid} session={session} user={user} />;
}
