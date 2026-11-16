import { Fragment, useRef } from "react";
import { commonStrings } from "@/components/strings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { overlayReturnFocus, useOverlayStore } from "@/features/shell/overlay-store";
import { comboKeys, GLOBAL_SHORTCUTS, isApplePlatform } from "./shortcuts";
import { shortcutStrings } from "./strings";

/** Satu baris: keterangan, lalu satu atau beberapa kombinasi tombol yang setara. */
type Entry = { label: string; combos: string[][] };
type Group = { title: string; entries: Entry[] };

function buildGroups(apple: boolean): Group[] {
  const mod = apple ? "⌘" : "Ctrl";
  const alt = apple ? "⌥" : "Alt";
  const shift = apple ? "⇧" : "Shift";
  const global = (id: keyof typeof GLOBAL_SHORTCUTS) => [comboKeys(GLOBAL_SHORTCUTS[id], apple)];

  return [
    {
      title: shortcutStrings.groupGeneral,
      entries: [
        { label: shortcutStrings.search, combos: global("search") },
        { label: shortcutStrings.newPage, combos: global("newPage") },
        { label: shortcutStrings.toggleSidebar, combos: global("toggleSidebar") },
        { label: shortcutStrings.showShortcuts, combos: global("showShortcuts") },
      ],
    },
    {
      title: shortcutStrings.groupSidebar,
      entries: [
        { label: shortcutStrings.sidebarNavigate, combos: [["↑"], ["↓"]] },
        { label: shortcutStrings.sidebarExpand, combos: [["→"], ["←"]] },
        { label: shortcutStrings.sidebarRename, combos: [["F2"]] },
        {
          label: shortcutStrings.sidebarReorder,
          combos: [
            [alt, "↑"],
            [alt, "↓"],
          ],
        },
        {
          label: shortcutStrings.sidebarNest,
          combos: [
            [alt, "→"],
            [alt, "←"],
          ],
        },
      ],
    },
    {
      title: shortcutStrings.groupEditor,
      entries: [
        { label: shortcutStrings.editorTitleEnter, combos: [["Enter"]] },
        { label: shortcutStrings.editorCommands, combos: [["/"]] },
        { label: shortcutStrings.editorBold, combos: [[mod, "B"]] },
        { label: shortcutStrings.editorItalic, combos: [[mod, "I"]] },
        { label: shortcutStrings.editorUnderline, combos: [[mod, "U"]] },
        { label: shortcutStrings.editorLink, combos: [[mod, "K"]] },
        { label: shortcutStrings.editorIndent, combos: [["Tab"], [shift, "Tab"]] },
        { label: shortcutStrings.editorUndo, combos: [[mod, "Z"]] },
        { label: shortcutStrings.editorRedo, combos: [[mod, shift, "Z"]] },
      ],
    },
  ];
}

/** Daftar shortcut. Dibuka dari menu akun atau dengan Ctrl+/. */
export function ShortcutsDialog() {
  const open = useOverlayStore((state) => state.shortcutsOpen);
  const setOpen = useOverlayStore((state) => state.setShortcutsOpen);
  const groups = buildGroups(isApplePlatform());
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        closeLabel={commonStrings.close}
        finalFocus={overlayReturnFocus}
        // Saat dibuka, fokus ada di dialognya sendiri, bukan di area gulir: bingkai fokus baru
        // tampil saat user memang berpindah ke sana dengan Tab.
        ref={popupRef}
        initialFocus={popupRef}
        className="sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>{shortcutStrings.title}</DialogTitle>
          <DialogDescription>{shortcutStrings.description}</DialogDescription>
        </DialogHeader>
        {/* Bisa difokus supaya daftarnya bisa digulir dengan keyboard. */}
        <section
          aria-label={shortcutStrings.title}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: area gulir harus bisa difokus agar bisa digulir dengan keyboard
          tabIndex={0}
          className="-mr-2 flex max-h-[60dvh] flex-col gap-5 overflow-y-auto rounded-md pr-2 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {groups.map((group) => (
            <section key={group.title} className="flex flex-col gap-1.5">
              <h3 className="font-medium text-muted-foreground text-xs">{group.title}</h3>
              <dl className="flex flex-col">
                {group.entries.map((entry) => (
                  <div
                    key={entry.label}
                    className="flex min-h-8 items-center justify-between gap-4 border-b py-1 last:border-b-0"
                  >
                    <dt>{entry.label}</dt>
                    <dd className="flex shrink-0 items-center gap-1.5">
                      {entry.combos.map((keys, index) => (
                        <Fragment key={keys.join("+")}>
                          {index > 0 ? (
                            <span className="text-muted-foreground text-xs">
                              {shortcutStrings.or}
                            </span>
                          ) : null}
                          <KbdGroup>
                            {keys.map((key) => (
                              <Kbd key={key}>{key}</Kbd>
                            ))}
                          </KbdGroup>
                        </Fragment>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </section>
      </DialogContent>
    </Dialog>
  );
}
