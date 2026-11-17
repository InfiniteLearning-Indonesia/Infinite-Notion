import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "@tanstack/react-router";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Plus } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { sortFavorites } from "@/features/pages/actions";
import { type DropProjection, type DropZone, projectDrop } from "@/features/pages/drop";
import {
  type FavoriteTarget,
  favoriteDropTarget,
  favoriteGapAt,
  favoriteKeyboardTarget,
} from "@/features/pages/favorite-order";
import { keyboardMoveTarget } from "@/features/pages/keyboard-move";
import { favoritesQueryOptions, usePageTree } from "@/features/pages/queries";
import { pageStrings } from "@/features/pages/strings";
import { ancestorsOf, flattenTree, type PageTree, type TreeRow } from "@/features/pages/tree";
import { useTreeStore } from "@/features/pages/tree-store";
import { usePageActions } from "@/features/pages/use-page-actions";
import { PageIcon, PageRow, ROW_BASE_PADDING, ROW_INDENT, type RowHandlers } from "./page-row";

/** Tinggi satu slot baris: 28px baris (`--row-height`) + 2px jarak. */
export const NAV_ROW_SIZE = 30;

type NavRow =
  | { kind: "section"; key: string; label: string; canCreate: boolean }
  | { kind: "page"; key: string; section: "favorites" | "tree"; row: TreeRow }
  | { kind: "note"; key: string; text: string };

type Indicator = { kind: "line" | "inside"; top: number; left: number };

const NO_ROWS: TreeRow[] = [];

const FAVORITE_PREFIX = "favorite:";

/** Indeks baris favorit pertama: tepat di bawah judul bagian Favorit. */
const FAVORITES_START = 1;
/** Seberapa jauh (dalam baris) pointer boleh keluar dari bagian Favorit saat mengurutkan. */
const FAVORITES_DROP_SLACK = 0.75;

function buildRows(tree: PageTree, treeRows: TreeRow[], favoriteIds: readonly string[]) {
  const rows: NavRow[] = [];

  const favorites = favoriteIds.flatMap((id) => tree.byId.get(id) ?? []);
  const shownFavorites = favorites.map((page) => page.id);
  if (favorites.length > 0) {
    rows.push({
      kind: "section",
      key: "section:favorites",
      label: pageStrings.sectionFavorites,
      canCreate: false,
    });
    for (const page of favorites) {
      rows.push({
        kind: "page",
        key: `favorite:${page.id}`,
        section: "favorites",
        row: { page, depth: 0, hasChildren: false, expanded: false },
      });
    }
  }

  rows.push({
    kind: "section",
    key: "section:pages",
    label: pageStrings.sectionPages,
    canCreate: true,
  });
  const treeStart = rows.length;
  if (treeRows.length === 0) {
    rows.push({ kind: "note", key: "note:empty", text: pageStrings.pagesEmpty });
  }
  for (const row of treeRows) {
    rows.push({ kind: "page", key: row.page.id, section: "tree", row });
  }
  return { rows, treeStart, shownFavorites };
}

const NO_FAVORITES: string[] = [];

/**
 * Daftar halaman di sidebar: bagian Favorit lalu tree halaman.
 *
 * Seluruh baris berada dalam satu daftar tervirtualisasi dengan tinggi baris tetap, jadi
 * jumlah elemen DOM tidak bertambah walau halamannya ribuan. Tinggi tetap itu juga yang
 * dipakai drag-and-drop: baris yang ditunjuk dihitung dari posisi pointer, bukan dari
 * elemen yang kebetulan sedang terpasang.
 */
export function PageNav() {
  const { data: tree, isPending, isError, refetch } = usePageTree();
  const { data: favorites } = useQuery(favoritesQueryOptions);
  const expanded = useTreeStore((state) => state.expanded);
  const activeId = useParams({ strict: false, select: (params) => params.pageId });
  const actions = usePageActions();

  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [indicator, setIndicator] = useState<Indicator | null>(null);
  /** Dibacakan pembaca layar setelah halaman dipindah lewat keyboard. */
  const [announcement, setAnnouncement] = useState("");

  const scrollRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const treeRows = useMemo(() => (tree ? flattenTree(tree, expanded) : NO_ROWS), [tree, expanded]);
  const favoriteIds = useMemo(
    () => sortFavorites(favorites ?? []).map((favorite) => favorite.pageId),
    [favorites],
  );
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);
  const { rows, treeStart, shownFavorites } = useMemo(
    () =>
      tree
        ? buildRows(tree, treeRows, favoriteIds)
        : { rows: [], treeStart: 0, shownFavorites: NO_FAVORITES },
    [tree, treeRows, favoriteIds],
  );

  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => NAV_ROW_SIZE,
    getItemKey: (index) => rows[index]?.key ?? index,
    overscan: 12,
  });

  // Nilai terbaru untuk dibaca dari handler yang identitasnya sengaja dibuat stabil.
  const navState = useRef({ rows, tree, shownFavorites });
  navState.current = { rows, tree, shownFavorites };

  /** Memfokus tautan sebuah baris; menunggu dulu jika barisnya baru akan dirender. */
  const focusRow = useCallback((key: string, attempt = 0) => {
    const link = listRef.current?.querySelector<HTMLElement>(
      `[data-nav-key="${CSS.escape(key)}"] a[href]`,
    );
    if (link) link.focus({ preventScroll: true });
    else if (attempt < 5) requestAnimationFrame(() => focusRow(key, attempt + 1));
  }, []);

  const handlers = useMemo<RowHandlers>(() => {
    const store = useTreeStore.getState();
    return {
      duplicate: actions.duplicate,
      focusNeighbor: (id, section, delta) => {
        const current = navState.current.rows;
        const key = section === "favorites" ? `favorite:${id}` : id;
        let index = current.findIndex((row) => row.key === key);
        if (index < 0) return;
        // Lewati judul bagian dan catatan; berhenti di ujung daftar.
        do index += delta;
        while (current[index] && current[index]?.kind !== "page");
        const target = current[index];
        if (!target) return;
        virtualizer.scrollToIndex(index, { align: "auto" });
        focusRow(target.key);
      },
      moveByKeyboard: (id, direction) => {
        const currentTree = navState.current.tree;
        if (!currentTree) return;
        const target = keyboardMoveTarget(currentTree, id, direction);
        if (!target) return;
        actions.move(id, target);
        if (target.parentId) store.expand(target.parentId);
        setPendingScrollId(id);
        setAnnouncement(pageStrings.moved(currentTree.byId.get(id)?.title || pageStrings.untitled));
        // Barisnya berpindah tempat di DOM dan kehilangan fokus; kembalikan ke baris itu.
        requestAnimationFrame(() => focusRow(id));
      },
      moveFavoriteByKeyboard: (id, direction) => {
        const target = favoriteKeyboardTarget(navState.current.shownFavorites, id, direction);
        if (!target) return;
        actions.reorderFavorite(id, target.beforeId);
        const title = navState.current.tree?.byId.get(id)?.title || pageStrings.untitled;
        setAnnouncement(pageStrings.moved(title));
        requestAnimationFrame(() => focusRow(`favorite:${id}`));
      },
      toggle: store.toggle,
      expand: store.expand,
      collapse: store.collapse,
      create: actions.create,
      startRename: setRenamingId,
      stopRename: () => setRenamingId(null),
      rename: (id, title) => actions.rename(id, title, { immediate: true }),
      setFavorite: actions.setFavorite,
      trash: actions.trash,
    };
  }, [actions, virtualizer, focusRow]);

  // Saat halaman dibuka (klik, alamat langsung, atau baru dibuat), pastikan barisnya
  // terlihat: buka semua leluhurnya, lalu gulir ke sana. Hanya sekali per halaman, supaya
  // induk yang sengaja ditutup user tidak terbuka lagi setiap ada perubahan data.
  const revealedId = useRef<string | null>(null);
  const [pendingScrollId, setPendingScrollId] = useState<string | null>(null);
  const activeKnown = Boolean(activeId && tree?.byId.has(activeId));
  useEffect(() => {
    if (!activeId || !activeKnown || !tree || revealedId.current === activeId) return;
    revealedId.current = activeId;
    const ancestors = ancestorsOf(tree, activeId);
    if (ancestors.length > 0) {
      useTreeStore.getState().expand(ancestors.map((page) => page.id));
    }
    setPendingScrollId(activeId);
  }, [activeId, activeKnown, tree]);

  useEffect(() => {
    if (!pendingScrollId) return;
    const index = rows.findIndex(
      (row) => row.kind === "page" && row.section === "tree" && row.row.page.id === pendingScrollId,
    );
    if (index < 0) return;
    virtualizer.scrollToIndex(index, { align: "auto" });
    setPendingScrollId(null);
  }, [pendingScrollId, rows, virtualizer]);

  // --- Drag-and-drop -------------------------------------------------------------------

  // Nilai terbaru untuk dibaca dari listener pointer, yang dipasang sekali per drag.
  const latest = useRef({ tree, treeRows, treeStart, shownFavorites });
  latest.current = { tree, treeRows, treeStart, shownFavorites };
  const drag = useRef<{
    id: string;
    /** Baris favorit hanya diurutkan di dalam bagian Favorit; baris tree dipindah di tree. */
    section: "favorites" | "tree";
    startX: number;
    x: number;
    y: number;
    projection: DropProjection | null;
    favoriteTarget: FavoriteTarget | null;
    frame: number;
    cleanup: () => void;
  } | null>(null);
  /** Waktu drag terakhir selesai, untuk menelan klik yang ikut terpicu saat tombol dilepas. */
  const dragEndedAt = useRef(0);

  const sensors = useSensors(
    // Baru dianggap menyeret setelah bergeser 6px, supaya klik biasa tetap membuka halaman.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  );

  const updateProjection = useCallback(() => {
    const state = drag.current;
    const list = listRef.current;
    const current = latest.current;
    if (!state || !list || !current.tree) return;
    state.frame = 0;

    const rect = list.getBoundingClientRect();
    // Di luar sidebar (dengan sedikit kelonggaran) berarti tidak dijatuhkan di mana pun.
    const insideSidebar = state.x >= rect.left - 24 && state.x <= rect.right + 24;
    const show = (next: Indicator | null) =>
      setIndicator((previous) =>
        previous?.kind === next?.kind &&
        previous?.top === next?.top &&
        previous?.left === next?.left
          ? previous
          : next,
      );

    if (state.section === "favorites") {
      const count = current.shownFavorites.length;
      const offset = (state.y - rect.top) / NAV_ROW_SIZE - FAVORITES_START;
      const near =
        insideSidebar && offset >= -FAVORITES_DROP_SLACK && offset <= count + FAVORITES_DROP_SLACK;
      const gap = favoriteGapAt(offset, count);
      const target = near ? favoriteDropTarget(current.shownFavorites, state.id, gap) : null;
      state.favoriteTarget = target;
      show(
        target
          ? { kind: "line", top: (FAVORITES_START + gap) * NAV_ROW_SIZE, left: ROW_BASE_PADDING }
          : null,
      );
      return;
    }

    let projection: DropProjection | null = null;
    if (insideSidebar) {
      const slot = (state.y - rect.top) / NAV_ROW_SIZE;
      const navIndex = Math.floor(slot);
      const within = slot - navIndex;
      let overIndex = navIndex - current.treeStart;
      let zone: DropZone = within < 0.25 ? "before" : within > 0.75 ? "after" : "inside";
      if (overIndex < 0) {
        // Di atas tree (judul bagian atau Favorit): sisipkan paling atas.
        overIndex = 0;
        zone = "before";
      } else if (overIndex >= current.treeRows.length) {
        overIndex = current.treeRows.length;
        zone = "before";
      }
      projection = projectDrop({
        tree: current.tree,
        rows: current.treeRows,
        dragId: state.id,
        overIndex,
        zone,
        depthOffset: Math.round((state.x - state.startX) / ROW_INDENT),
      });
    }
    state.projection = projection;
    show(
      projection
        ? {
            kind: projection.kind,
            top: (current.treeStart + projection.gap) * NAV_ROW_SIZE,
            left: ROW_BASE_PADDING + projection.depth * ROW_INDENT,
          }
        : null,
    );
  }, []);

  const stopDrag = useCallback(() => {
    const state = drag.current;
    if (state) {
      state.cleanup();
      if (state.frame) cancelAnimationFrame(state.frame);
    }
    drag.current = null;
    dragEndedAt.current = Date.now();
    setDragId(null);
    setIndicator(null);
    return state;
  }, []);

  // Jika komponen dilepas di tengah drag, listener global ikut dilepas.
  useEffect(() => () => void stopDrag(), [stopDrag]);

  function handleDragStart(event: DragStartEvent) {
    const origin = event.activatorEvent as PointerEvent;
    const schedule = () => {
      const state = drag.current;
      if (state && !state.frame) state.frame = requestAnimationFrame(updateProjection);
    };
    const onPointerMove = (move: PointerEvent) => {
      const state = drag.current;
      if (!state) return;
      state.x = move.clientX;
      state.y = move.clientY;
      schedule();
    };
    const scroller = scrollRef.current;
    window.addEventListener("pointermove", onPointerMove);
    // Daftar bisa bergulir sendiri saat pointer di tepi; baris di bawah pointer ikut berubah.
    scroller?.addEventListener("scroll", schedule, { passive: true });

    // Baris favorit memakai ID draggable `favorite:<pageId>` (lihat PageRow).
    const draggableId = String(event.active.id);
    const section = draggableId.startsWith(FAVORITE_PREFIX) ? "favorites" : "tree";
    const id = section === "favorites" ? draggableId.slice(FAVORITE_PREFIX.length) : draggableId;
    drag.current = {
      id,
      section,
      startX: origin.clientX,
      x: origin.clientX,
      y: origin.clientY,
      projection: null,
      favoriteTarget: null,
      frame: 0,
      cleanup: () => {
        window.removeEventListener("pointermove", onPointerMove);
        scroller?.removeEventListener("scroll", schedule);
      },
    };
    setDragId(id);
    setRenamingId(null);
  }

  function handleDragEnd(_event: DragEndEvent) {
    // Hitung sekali lagi dengan posisi pointer terakhir, lalu terapkan.
    updateProjection();
    const state = stopDrag();
    if (state?.section === "favorites") {
      if (state.favoriteTarget) actions.reorderFavorite(state.id, state.favoriteTarget.beforeId);
      return;
    }
    const projection = state?.projection;
    if (!state || !projection || projection.noop) return;
    actions.move(state.id, { parentId: projection.parentId, position: projection.position });
    if (projection.parentId) useTreeStore.getState().expand(projection.parentId);
  }

  if (isPending) {
    return (
      <div
        className="flex flex-col gap-2 px-4 py-3"
        role="status"
        aria-label={pageStrings.pagesLoading}
      >
        {/* Kerangka diam untuk muatan pertama; tidak berkedip. */}
        <div className="h-3 w-3/4 rounded-sm bg-foreground/10" />
        <div className="h-3 w-1/2 rounded-sm bg-foreground/10" />
        <div className="h-3 w-2/3 rounded-sm bg-foreground/10" />
      </div>
    );
  }

  if (isError || !tree) {
    return (
      <div className="flex flex-col items-start gap-2 px-4 py-3">
        <p className="text-muted-foreground text-xs">{pageStrings.pagesLoadFailed}</p>
        <Button variant="outline" size="sm" onClick={() => void refetch()}>
          {pageStrings.retry}
        </Button>
      </div>
    );
  }

  const dragPage = dragId ? tree.byId.get(dragId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => void stopDrag()}
    >
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
        <div
          ref={listRef}
          className="relative"
          style={{ height: virtualizer.getTotalSize() }}
          // Melepas tombol di atas baris yang sama ikut memicu klik; jangan sampai itu
          // membuka halaman tepat setelah menyeret.
          onClickCapture={(event) => {
            if (Date.now() - dragEndedAt.current > 50) return;
            event.preventDefault();
            event.stopPropagation();
          }}
        >
          {virtualizer.getVirtualItems().map((item) => {
            const row = rows[item.index];
            if (!row) return null;
            return (
              <div
                key={item.key}
                data-nav-key={row.key}
                className="absolute inset-x-0 top-0"
                style={{ height: NAV_ROW_SIZE, transform: `translateY(${item.start}px)` }}
              >
                {row.kind === "page" ? (
                  <PageRow
                    row={row.row}
                    section={row.section}
                    active={row.row.page.id === activeId}
                    renaming={row.section === "tree" && row.row.page.id === renamingId}
                    favorite={favoriteSet.has(row.row.page.id)}
                    handlers={handlers}
                  />
                ) : row.kind === "section" ? (
                  <div className="flex h-(--row-height) items-center justify-between pr-1 pl-2">
                    <h2 className="font-medium text-muted-foreground text-xs">{row.label}</h2>
                    {row.canCreate ? (
                      <button
                        type="button"
                        aria-label={pageStrings.newPage}
                        onClick={() => actions.create(null)}
                        className="flex h-7 w-6 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-foreground/10 focus-visible:ring-2 focus-visible:ring-ring/60"
                      >
                        <Plus aria-hidden="true" className="size-4" />
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p className="flex h-(--row-height) items-center px-2 text-muted-foreground text-xs">
                    {row.text}
                  </p>
                )}
              </div>
            );
          })}

          {/* Penanda tempat jatuh: ungu brand sebagai aksen. */}
          {indicator?.kind === "line" ? (
            <div
              data-drop-indicator="line"
              aria-hidden="true"
              className="pointer-events-none absolute right-0 h-0.5 rounded-full bg-brand"
              style={{ top: indicator.top - 2, left: indicator.left }}
            />
          ) : null}
          {indicator?.kind === "inside" ? (
            <div
              data-drop-indicator="inside"
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 h-(--row-height) rounded-md bg-brand-soft"
              style={{ top: indicator.top }}
            />
          ) : null}
        </div>
      </div>

      <div aria-live="polite" className="sr-only">
        {announcement}
      </div>

      <DragOverlay dropAnimation={null}>
        {dragPage ? (
          <div className="flex h-(--row-height) w-fit max-w-56 items-center gap-1.5 rounded-md bg-popover px-2 text-popover-foreground text-sm shadow-md ring-1 ring-foreground/10">
            <PageIcon page={dragPage} />
            <span className="truncate">{dragPage.title || pageStrings.untitled}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
