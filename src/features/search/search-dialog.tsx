import { useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Command } from "cmdk";
import { Plus, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Kbd } from "@/components/ui/kbd";
import { preloadEditor } from "@/features/editor/lazy-editor";
import { pagesQueryOptions, usePageTree } from "@/features/pages/queries";
import { pageStrings } from "@/features/pages/strings";
import { usePageActions } from "@/features/pages/use-page-actions";
import { overlayReturnFocus, useOverlayStore } from "@/features/shell/overlay-store";
import { closeSidebarOnNarrowScreen } from "@/features/shell/sidebar-store";
import { PageIcon } from "@/features/sidebar/page-row";
import { matchTitles, mergeResults, recentItems, type SearchItem } from "./local-search";
import { SEARCH_QUERY_MAX_LENGTH, searchQueryOptions } from "./queries";
import { useRecentStore } from "./recent-store";
import { searchStrings } from "./strings";

/** Jeda setelah ketikan terakhir sebelum kueri dikirim ke server. */
const SERVER_DEBOUNCE_MS = 150;
const RESULT_LIMIT = 20;
const RECENT_LIMIT = 8;

const itemClass =
  "flex min-h-9 cursor-default select-none items-center gap-2.5 rounded-md px-2 py-1.5 text-sm outline-none data-[selected=true]:bg-accent";
const groupClass =
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group-heading]]:text-xs";

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

function ResultItem({ item, onOpen }: { item: SearchItem; onOpen: (id: string) => void }) {
  return (
    <Command.Item value={item.id} onSelect={() => onOpen(item.id)} className={itemClass}>
      <PageIcon page={item} className="self-start mt-0.5" />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex min-w-0 items-baseline gap-2">
          <span className={item.title ? "truncate" : "truncate text-muted-foreground"}>
            {item.title || pageStrings.untitled}
          </span>
          {item.path.length > 0 ? (
            <span className="min-w-0 shrink-[2] truncate text-muted-foreground text-xs">
              {item.path.join(" / ")}
            </span>
          ) : null}
        </div>
        {item.snippet ? (
          <span className="truncate text-muted-foreground text-xs">
            {item.snippet.map((segment, index) =>
              segment.match ? (
                <mark
                  // biome-ignore lint/suspicious/noArrayIndexKey: potongan cuplikan tidak punya identitas lain dan tidak pernah berpindah urutan
                  key={index}
                  className="rounded-xs bg-brand-soft text-foreground"
                >
                  {segment.text}
                </mark>
              ) : (
                segment.text
              ),
            )}
          </span>
        ) : null}
      </div>
    </Command.Item>
  );
}

/**
 * Palet pencarian (Ctrl+K). Judul dicocokkan langsung dari daftar halaman yang sudah ada di
 * perangkat, jadi hasil muncul di setiap ketikan; kecocokan di isi halaman menyusul dari
 * server dan hanya menambah baris di bawahnya.
 */
export default function SearchDialog() {
  const open = useOverlayStore((state) => state.searchOpen);
  const setOpen = useOverlayStore((state) => state.setSearchOpen);
  const router = useRouter();
  const actions = usePageActions();
  const recentIds = useRecentStore((state) => state.ids);
  const { data: pages } = useQuery(pagesQueryOptions);
  const { data: tree } = usePageTree();

  const [input, setInput] = useState("");
  const query = input.trim().slice(0, SEARCH_QUERY_MAX_LENGTH);
  const serverQuery = useDebounced(query, SERVER_DEBOUNCE_MS);
  const server = useQuery(searchQueryOptions(serverQuery));

  // Membuka palet hampir selalu berakhir dengan membuka halaman; editornya disiapkan lebih dulu.
  useEffect(() => {
    if (open) preloadEditor();
  }, [open]);

  const items = useMemo(() => {
    if (!tree || !pages) return [];
    if (!query) {
      return recentItems({
        tree,
        pages,
        recentIds,
        untitled: pageStrings.untitled,
        limit: RECENT_LIMIT,
      });
    }
    return mergeResults({
      tree,
      local: matchTitles(pages, query, RESULT_LIMIT),
      server: server.data ?? [],
      untitled: pageStrings.untitled,
      limit: RESULT_LIMIT,
    });
  }, [tree, pages, query, recentIds, server.data]);

  // "Tidak ada hasil" baru boleh tampil setelah server menjawab kueri yang sedang diketik.
  const serverSettled = serverQuery === query && !server.isFetching;

  function close() {
    setOpen(false);
  }

  function openPage(pageId: string) {
    close();
    closeSidebarOnNarrowScreen();
    void router.navigate({ to: "/p/$pageId", params: { pageId } });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setInput("");
      }}
    >
      <DialogContent
        // Saat ditutup, fokus kembali ke tempat semula (misalnya ke isi editor).
        finalFocus={overlayReturnFocus}
        className="top-[12dvh] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl"
      >
        <DialogTitle className="sr-only">{searchStrings.title}</DialogTitle>
        <DialogDescription className="sr-only">{searchStrings.description}</DialogDescription>
        <Command shouldFilter={false} loop label={searchStrings.title} className="flex flex-col">
          <div className="flex h-11 items-center gap-2.5 border-b px-3.5">
            <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <Command.Input
              autoFocus
              value={input}
              onValueChange={setInput}
              // Kotak ini satu-satunya kontrol di palet (hasil dipilih dengan tombol panah),
              // jadi Tab tidak punya tujuan lain; tanpa ini fokus pindah ke elemen penjaga
              // dialog yang tidak terlihat.
              onKeyDown={(event) => {
                if (event.key === "Tab") event.preventDefault();
              }}
              maxLength={SEARCH_QUERY_MAX_LENGTH}
              placeholder={searchStrings.placeholder}
              className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>

          <Command.List className="max-h-[min(24rem,60dvh)] overflow-y-auto p-1.5">
            {query && items.length === 0 && serverSettled ? (
              <Command.Empty className="px-2 py-6 text-center text-muted-foreground text-sm">
                {searchStrings.empty(query)}
              </Command.Empty>
            ) : null}
            {!query && items.length === 0 && pages ? (
              <p className="px-2 py-4 text-center text-muted-foreground text-sm">
                {searchStrings.emptyWorkspace}
              </p>
            ) : null}

            {items.length > 0 ? (
              <Command.Group
                heading={query ? searchStrings.groupResults : searchStrings.groupRecent}
                className={groupClass}
              >
                {items.map((item) => (
                  <ResultItem key={item.id} item={item} onOpen={openPage} />
                ))}
              </Command.Group>
            ) : null}

            {query ? null : (
              <Command.Group heading={searchStrings.groupActions} className={groupClass}>
                <Command.Item
                  value="action:new-page"
                  onSelect={() => {
                    close();
                    actions.create(null);
                  }}
                  className={itemClass}
                >
                  <Plus aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  {searchStrings.newPage}
                </Command.Item>
              </Command.Group>
            )}

            {query && server.isError ? (
              <p role="status" className="px-2 py-2 text-muted-foreground text-xs">
                {searchStrings.failed}
              </p>
            ) : null}
          </Command.List>

          <div
            aria-hidden="true"
            className="flex h-9 items-center gap-4 border-t px-3.5 text-muted-foreground text-xs"
          >
            <span className="flex items-center gap-1.5">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd>
              {searchStrings.hintNavigate}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Enter</Kbd>
              {searchStrings.hintOpen}
            </span>
            <span className="flex items-center gap-1.5">
              <Kbd>Esc</Kbd>
              {searchStrings.hintClose}
            </span>
          </div>
        </Command>
      </DialogContent>
    </Dialog>
  );
}
