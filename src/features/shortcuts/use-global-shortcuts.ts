import { useEffect, useRef } from "react";
import { GLOBAL_SHORTCUTS, matchesCombo, type ShortcutId } from "./shortcuts";

export type ShortcutHandlers = Record<ShortcutId, () => void>;

/**
 * Ctrl+K di dalam editor berarti "buat tautan" jika ada teks yang dipilih (shortcut bawaan
 * BlockNote). Dalam keadaan itu pencarian mengalah; tanpa teks terpilih, Ctrl+K membuka
 * pencarian seperti di tempat lain.
 */
function editorWantsLinkShortcut(event: KeyboardEvent): boolean {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest(".bn-editor")) return false;
  const selection = window.getSelection();
  return Boolean(selection && !selection.isCollapsed);
}

/**
 * Memasang shortcut global selama komponen pemanggil terpasang. Didengarkan pada fase
 * capture, supaya kombinasi yang ditangani di sini tidak ikut diproses editor.
 */
export function useGlobalShortcuts(handlers: ShortcutHandlers): void {
  const latest = useRef(handlers);
  latest.current = handlers;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      for (const id of Object.keys(GLOBAL_SHORTCUTS) as ShortcutId[]) {
        if (!matchesCombo(event, GLOBAL_SHORTCUTS[id])) continue;
        if (id === "search" && editorWantsLinkShortcut(event)) return;
        event.preventDefault();
        event.stopPropagation();
        latest.current[id]();
        return;
      }
    }
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () => window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, []);
}
