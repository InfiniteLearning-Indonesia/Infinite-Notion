import { useDraggable } from "@dnd-kit/core";
import { Link } from "@tanstack/react-router";
import {
  ChevronRight,
  Copy,
  FileText,
  MoreHorizontal,
  Pencil,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import { memo, useEffect, useRef, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { TITLE_MAX_LENGTH } from "@/features/pages/actions";
import type { KeyboardMove } from "@/features/pages/keyboard-move";
import { pageStrings } from "@/features/pages/strings";
import type { TreeRow } from "@/features/pages/tree";
import type { Page } from "@/features/pages/types";
import { closeSidebarOnNarrowScreen } from "@/features/shell/sidebar-store";
import { cn } from "@/lib/utils";

/** Jarak kiri baris di akar dan tambahan per tingkat, dalam px. Dipakai juga garis penanda drop. */
export const ROW_BASE_PADDING = 4;
export const ROW_INDENT = 12;

export type RowHandlers = {
  toggle: (id: string) => void;
  expand: (id: string) => void;
  collapse: (id: string) => void;
  create: (parentId: string | null) => void;
  startRename: (id: string) => void;
  stopRename: () => void;
  rename: (id: string, title: string) => void;
  setFavorite: (id: string, favorite: boolean) => void;
  duplicate: (id: string) => void;
  trash: (id: string) => void;
  /** Memindahkan fokus ke baris halaman sebelum (-1) atau sesudahnya (+1). */
  focusNeighbor: (id: string, section: "favorites" | "tree", delta: -1 | 1) => void;
  /** Memindahkan halaman lewat keyboard (Alt + tombol panah). */
  moveByKeyboard: (id: string, direction: KeyboardMove) => void;
  /** Memindahkan favorit naik atau turun di bagian Favorit (Alt + panah atas/bawah). */
  moveFavoriteByKeyboard: (id: string, direction: "up" | "down") => void;
};

const MOVE_BY_KEY: Record<string, KeyboardMove | undefined> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowRight: "indent",
  ArrowLeft: "outdent",
};

type PageRowProps = {
  row: TreeRow;
  /** Baris di bagian Favorit tidak punya anak panah dan hanya bisa diurutkan di dalam bagiannya. */
  section: "favorites" | "tree";
  active: boolean;
  renaming: boolean;
  favorite: boolean;
  handlers: RowHandlers;
};

const actionButton =
  "flex h-7 w-6 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring/60";

export function PageIcon({ page, className }: { page: Pick<Page, "icon">; className?: string }) {
  if (page.icon) {
    return (
      <span aria-hidden="true" className={cn("w-4 shrink-0 text-center leading-none", className)}>
        {page.icon}
      </span>
    );
  }
  return (
    <FileText
      aria-hidden="true"
      className={cn("size-4 shrink-0 text-muted-foreground", className)}
    />
  );
}

function RenameInput({
  page,
  onCommit,
  onDone,
}: {
  page: Page;
  onCommit: (title: string) => void;
  onDone: () => void;
}) {
  const [value, setValue] = useState(page.title);
  const inputRef = useRef<HTMLInputElement>(null);
  const finished = useRef(false);

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, []);

  function finish(save: boolean) {
    if (finished.current) return;
    finished.current = true;
    if (save) onCommit(value);
    onDone();
  }

  return (
    <input
      ref={inputRef}
      aria-label={pageStrings.renameLabel}
      value={value}
      maxLength={TITLE_MAX_LENGTH}
      placeholder={pageStrings.untitled}
      onChange={(event) => setValue(event.target.value)}
      onBlur={() => finish(true)}
      onKeyDown={(event) => {
        if (event.key === "Enter") finish(true);
        if (event.key === "Escape") finish(false);
        // Jangan sampai tombol panah ditangkap baris di atasnya.
        event.stopPropagation();
      }}
      // Mengetik di input tidak boleh memulai drag.
      onPointerDown={(event) => event.stopPropagation()}
      className="h-6 min-w-0 flex-1 rounded-sm bg-background px-1 text-sm outline-none ring-2 ring-ring/60"
    />
  );
}

function RowMenu({
  page,
  favorite,
  handlers,
}: {
  page: Page;
  favorite: boolean;
  handlers: RowHandlers;
}) {
  const renameRequested = useRef(false);

  return (
    <DropdownMenu
      // Ubah nama baru dimulai setelah menu selesai tertutup. Saat menu tertutup, fokus
      // dikembalikan ke tombol pemicunya; input yang muncul lebih awal akan langsung
      // kehilangan fokus dan menganggap pengubahan nama selesai.
      onOpenChangeComplete={(open) => {
        if (open || !renameRequested.current) return;
        renameRequested.current = false;
        handlers.startRename(page.id);
      }}
    >
      <DropdownMenuTrigger aria-label={pageStrings.moreActions} className={actionButton}>
        <MoreHorizontal aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuItem
          onClick={() => {
            renameRequested.current = true;
          }}
        >
          <Pencil aria-hidden="true" />
          {pageStrings.rename}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handlers.setFavorite(page.id, !favorite)}>
          <Star aria-hidden="true" />
          {favorite ? pageStrings.removeFavorite : pageStrings.addFavorite}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => handlers.duplicate(page.id)}>
          <Copy aria-hidden="true" />
          {pageStrings.duplicate}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => handlers.trash(page.id)}>
          <Trash2 aria-hidden="true" />
          {pageStrings.delete}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Satu baris halaman di sidebar. Di-memo: hanya baris yang datanya berubah yang dirender ulang. */
export const PageRow = memo(function PageRow({
  row,
  section,
  active,
  renaming,
  favorite,
  handlers,
}: PageRowProps) {
  const { page, depth, hasChildren, expanded } = row;
  const inTree = section === "tree";
  const { setNodeRef, listeners, isDragging } = useDraggable({
    id: inTree ? page.id : `favorite:${page.id}`,
    disabled: renaming,
  });

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      data-page-row={page.id}
      data-section={section}
      data-active={active ? "" : undefined}
      className={cn(
        "group/row relative flex h-(--row-height) select-none items-center rounded-md pr-1 text-sm transition-colors duration-120 ease-snappy hover:bg-sidebar-accent focus-within:bg-sidebar-accent data-active:bg-sidebar-accent data-active:font-medium",
        isDragging && "opacity-50",
      )}
      style={{ paddingLeft: ROW_BASE_PADDING + depth * ROW_INDENT }}
    >
      {/* Indikator halaman aktif: ungu brand sebagai aksen, bukan warna teks. */}
      <span
        aria-hidden="true"
        className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-brand opacity-0 group-data-active/row:opacity-100"
      />

      {inTree && hasChildren ? (
        <button
          type="button"
          aria-label={expanded ? pageStrings.collapse : pageStrings.expand}
          aria-expanded={expanded}
          onClick={() => handlers.toggle(page.id)}
          className="flex h-7 w-5 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <ChevronRight
            aria-hidden="true"
            className={cn(
              "size-3.5 transition-transform duration-120 ease-snappy",
              expanded && "rotate-90",
            )}
          />
        </button>
      ) : (
        <span aria-hidden="true" className="w-5 shrink-0" />
      )}

      {renaming ? (
        <>
          <PageIcon page={page} className="mr-1.5" />
          <RenameInput
            page={page}
            onCommit={(title) => handlers.rename(page.id, title)}
            onDone={handlers.stopRename}
          />
        </>
      ) : (
        <Link
          to="/p/$pageId"
          params={{ pageId: page.id }}
          // Tautan bisa diseret oleh browser secara bawaan, dan itu membatalkan drag milik kita.
          draggable={false}
          aria-current={active ? "page" : undefined}
          onClick={closeSidebarOnNarrowScreen}
          onKeyDown={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return;
            if (event.key === "F2") handlers.startRename(page.id);

            // Alt + panah memindahkan halaman: padanan drag-and-drop tanpa mouse. Di bagian
            // Favorit hanya naik dan turun (mengubah urutan favorit, bukan letak halaman).
            if (event.altKey) {
              const direction = MOVE_BY_KEY[event.key];
              if (!direction) return;
              if (inTree) {
                event.preventDefault();
                handlers.moveByKeyboard(page.id, direction);
              } else if (direction === "up" || direction === "down") {
                event.preventDefault();
                handlers.moveFavoriteByKeyboard(page.id, direction);
              }
              return;
            }

            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              handlers.focusNeighbor(page.id, section, event.key === "ArrowDown" ? 1 : -1);
              return;
            }
            if (!inTree || !hasChildren) return;
            if (event.key === "ArrowRight") handlers.expand(page.id);
            if (event.key === "ArrowLeft") handlers.collapse(page.id);
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 self-stretch rounded-md pr-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          <PageIcon page={page} />
          <span className={cn("truncate", !page.title && "text-muted-foreground")}>
            {page.title || pageStrings.untitled}
          </span>
        </Link>
      )}

      {renaming ? null : (
        // Tombol aksi muncul saat baris di-hover, difokus, atau menunya terbuka; di layar
        // sentuh (tanpa hover) selalu tampil.
        <div className="hidden shrink-0 items-center group-focus-within/row:flex group-hover/row:flex group-has-data-popup-open/row:flex [@media(hover:none)]:flex">
          <RowMenu page={page} favorite={favorite} handlers={handlers} />
          <button
            type="button"
            aria-label={pageStrings.addChild}
            onClick={() => handlers.create(page.id)}
            className={actionButton}
          >
            <Plus aria-hidden="true" className="size-4" />
          </button>
        </div>
      )}
    </div>
  );
});
