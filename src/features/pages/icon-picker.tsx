import { Search } from "lucide-react";
import {
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { type Emoji, type EmojiGroup, loadEmojiGroups, searchEmojis } from "./emoji-data";
import { pageStrings } from "./strings";

const COLUMNS = 8;
const SEARCH_LIMIT = 96;

const emojiButton =
  "flex size-9 items-center justify-center rounded-md text-xl leading-none outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring/60";

function EmojiGrid({
  emojis,
  onPick,
  firstTabbable,
}: {
  emojis: readonly Emoji[];
  onPick: (emoji: string) => void;
  firstTabbable: boolean;
}) {
  return (
    <div className="grid grid-cols-8">
      {emojis.map((item, index) => (
        <button
          key={item.emoji}
          type="button"
          data-emoji=""
          // Hanya satu emoji yang masuk urutan Tab; sisanya dicapai dengan tombol panah.
          tabIndex={firstTabbable && index === 0 ? 0 : -1}
          aria-label={item.label}
          title={item.label}
          onClick={() => onPick(item.emoji)}
          className={emojiButton}
        >
          <span aria-hidden="true">{item.emoji}</span>
        </button>
      ))}
    </div>
  );
}

function PickerBody({ onPick }: { onPick: (emoji: string) => void }) {
  const [groups, setGroups] = useState<EmojiGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  // Isi pemilih baru dirender setelah popover terbuka, jadi fokus dipindahkan ke kotak cari
  // di sini (pemilih ini memang dibuka untuk mencari atau memilih emoji).
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    let active = true;
    loadEmojiGroups().then(
      (loaded) => active && setGroups(loaded),
      () => active && setFailed(true),
    );
    return () => {
      active = false;
    };
  }, []);

  const trimmed = query.trim();
  const results = useMemo(
    () => (groups && trimmed ? searchEmojis(groups, trimmed, SEARCH_LIMIT) : []),
    [groups, trimmed],
  );

  const buttons = () =>
    Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-emoji]") ?? []);

  /** Tombol panah berpindah antar-emoji; dari baris teratas, panah atas kembali ke kotak cari. */
  function onGridKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const step =
      event.key === "ArrowRight"
        ? 1
        : event.key === "ArrowLeft"
          ? -1
          : event.key === "ArrowDown"
            ? COLUMNS
            : event.key === "ArrowUp"
              ? -COLUMNS
              : 0;
    if (step === 0) return;
    const all = buttons();
    const index = all.indexOf(document.activeElement as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const target = index + step;
    if (target < 0) inputRef.current?.focus();
    else all[Math.min(target, all.length - 1)]?.focus();
  }

  return (
    <>
      <div className="flex h-10 shrink-0 items-center gap-2 border-b px-3">
        <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        <input
          ref={inputRef}
          value={query}
          aria-label={pageStrings.iconSearchLabel}
          placeholder={pageStrings.iconSearchPlaceholder}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              buttons()[0]?.focus();
            }
            // Enter memilih hasil pertama, supaya cukup mengetik lalu Enter.
            if (event.key === "Enter" && results[0]) {
              event.preventDefault();
              onPick(results[0].emoji);
            }
          }}
          className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
        />
      </div>

      {/* biome-ignore lint/a11y/noStaticElementInteractions: hanya meneruskan tombol panah antar-tombol emoji di dalamnya */}
      <div ref={listRef} onKeyDown={onGridKeyDown} className="h-72 overflow-y-auto p-2">
        {failed ? (
          <p role="alert" className="px-1 py-4 text-muted-foreground">
            {pageStrings.iconLoadFailed}
          </p>
        ) : !groups ? (
          <div role="status" aria-label={pageStrings.iconLoading} className="h-full" />
        ) : trimmed ? (
          results.length > 0 ? (
            <section aria-label={pageStrings.iconSearchResults}>
              <EmojiGrid emojis={results} onPick={onPick} firstTabbable />
            </section>
          ) : (
            <p className="px-1 py-4 text-center text-muted-foreground">
              {pageStrings.iconSearchEmpty}
            </p>
          )
        ) : (
          groups.map((group, index) => (
            <section
              key={group.id}
              aria-label={pageStrings.iconGroups[group.id]}
              // Grup di luar layar tidak digambar sampai digulir ke sana.
              className="[contain-intrinsic-size:auto_18rem] [content-visibility:auto]"
            >
              <h3 className="px-1 pt-2 pb-1 font-medium text-muted-foreground text-xs">
                {pageStrings.iconGroups[group.id]}
              </h3>
              <EmojiGrid emojis={group.emojis} onPick={onPick} firstTabbable={index === 0} />
            </section>
          ))
        )}
      </div>
    </>
  );
}

/**
 * Pemilih ikon halaman (emoji). `trigger` adalah tombol pembukanya. Daftar emoji baru dimuat
 * saat pemilih pertama kali dibuka.
 */
export function IconPicker({
  trigger,
  children,
  hasIcon,
  onPick,
  onRemove,
}: {
  trigger: ReactElement;
  /** Isi tombol pembuka. */
  children: ReactNode;
  hasIcon: boolean;
  onPick: (emoji: string) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={trigger}>{children}</PopoverTrigger>
      <PopoverContent className="w-[19.5rem]">
        <PopoverTitle className="sr-only">{pageStrings.iconPickerTitle}</PopoverTitle>
        {open ? (
          <PickerBody
            onPick={(emoji) => {
              onPick(emoji);
              setOpen(false);
            }}
          />
        ) : null}
        {hasIcon ? (
          <div className="flex shrink-0 justify-end border-t p-1.5">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                onRemove();
                setOpen(false);
              }}
            >
              {pageStrings.removeIcon}
            </Button>
          </div>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}
