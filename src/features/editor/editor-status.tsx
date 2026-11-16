import { useParams } from "@tanstack/react-router";
import { Check, CloudOff, CloudUpload } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { initialsOf } from "@/features/shell/user-menu";
import { type Collaborator, type SyncStatus, usePresenceStore } from "./presence-store";
import { editorStrings } from "./strings";

/** Paling banyak avatar yang ditampilkan sebelum sisanya diringkas menjadi "+N". */
const MAX_AVATARS = 4;

const STATUS: Record<SyncStatus, { label: string; hint: string; Icon: typeof Check }> = {
  saved: { label: editorStrings.statusSaved, hint: editorStrings.statusSavedHint, Icon: Check },
  saving: {
    label: editorStrings.statusSaving,
    hint: editorStrings.statusSavingHint,
    Icon: CloudUpload,
  },
  offline: {
    label: editorStrings.statusOffline,
    hint: editorStrings.statusOfflineHint,
    Icon: CloudOff,
  },
};

/** Status baru ditampilkan setelah bertahan selama ini, supaya indikator tidak berkedip. */
const STATUS_SETTLE_MS = 600;

/**
 * Status yang ditampilkan. "Tersimpan" muncul seketika; "Menyimpan" dan "Offline" hanya jika
 * bertahan, karena keduanya biasanya lewat dalam sekejap (ketikan biasa, sambungan awal).
 */
function useSettledStatus(status: SyncStatus): SyncStatus {
  const [shown, setShown] = useState<SyncStatus>("saved");
  useEffect(() => {
    if (status === "saved") {
      setShown("saved");
      return;
    }
    const timer = setTimeout(() => setShown(status), STATUS_SETTLE_MS);
    return () => clearTimeout(timer);
  }, [status]);
  return shown;
}

function CollaboratorAvatar({ person }: { person: Collaborator }) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <li
            className="-ml-1.5 rounded-full bg-background p-0.5 first:ml-0"
            // Lingkar berwarna sama dengan cursor orang itu di dalam dokumen.
            style={{ boxShadow: `inset 0 0 0 2px ${person.color}` }}
          />
        }
      >
        <Avatar className="size-6" aria-label={person.name}>
          {person.image ? (
            <AvatarImage src={person.image} alt="" referrerPolicy="no-referrer" />
          ) : null}
          <AvatarFallback className="text-[0.625rem] text-foreground">
            {initialsOf(person.name)}
          </AvatarFallback>
        </Avatar>
      </TooltipTrigger>
      <TooltipContent side="bottom">{person.name}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Bagian kanan topbar saat sebuah halaman dibuka: siapa saja yang sedang membukanya dan
 * status penyimpanan. Tidak menampilkan apa pun sampai editor halaman itu terpasang.
 */
export function EditorStatus() {
  const openPageId = useParams({ strict: false, select: (params) => params.pageId });
  const pageId = usePresenceStore((state) => state.pageId);
  const status = usePresenceStore((state) => state.status);
  const collaborators = usePresenceStore((state) => state.collaborators);
  const shownStatus = useSettledStatus(status);

  if (!openPageId || openPageId !== pageId) return null;

  const { label, hint, Icon } = STATUS[shownStatus];
  const shown = collaborators.slice(0, MAX_AVATARS);
  const hidden = collaborators.length - shown.length;

  return (
    <div className="flex shrink-0 items-center gap-3">
      {collaborators.length > 0 ? (
        <ul aria-label={editorStrings.collaborators} className="flex items-center">
          {shown.map((person) => (
            <CollaboratorAvatar key={person.id} person={person} />
          ))}
          {hidden > 0 ? (
            <li
              className="ml-1 text-muted-foreground text-xs tabular-nums"
              title={editorStrings.moreCollaborators(hidden)}
            >
              +{hidden}
            </li>
          ) : null}
        </ul>
      ) : null}

      <Tooltip>
        <TooltipTrigger
          render={
            <span
              role="status"
              // Status sebenarnya saat ini (tanpa penghalusan), untuk test dan alat bantu.
              data-sync-status={status}
              data-sync-shown={shownStatus}
              className="flex items-center gap-1.5 text-muted-foreground text-xs"
            />
          }
        >
          <Icon aria-hidden="true" className="size-3.5" />
          {/* Di layar sempit cukup ikonnya; teksnya tetap terbaca pembaca layar. */}
          <span className="max-sm:sr-only">{label}</span>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-64">
          {hint}
        </TooltipContent>
      </Tooltip>
    </div>
  );
}
