import { type KeyboardEvent, type PointerEvent, type RefObject, useRef } from "react";
import {
  clampSidebarWidth,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  useSidebarStore,
} from "./sidebar-store";
import { shellStrings } from "./strings";

const KEYBOARD_STEP = 16;

/**
 * Pegangan di tepi kanan sidebar untuk mengubah lebarnya.
 * Selama digeser, lebar ditulis langsung ke variabel CSS di elemen shell (tanpa render ulang
 * React di tiap frame) dan baru disimpan ke store saat dilepas.
 */
export function ResizeHandle({ shellRef }: { shellRef: RefObject<HTMLDivElement | null> }) {
  const width = useSidebarStore((state) => state.width);
  const setWidth = useSidebarStore((state) => state.setWidth);
  const draggedWidth = useRef<number | null>(null);

  function handlePointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    draggedWidth.current = width;
    document.body.style.userSelect = "none";
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    if (draggedWidth.current === null) return;
    const next = clampSidebarWidth(event.clientX);
    draggedWidth.current = next;
    shellRef.current?.style.setProperty("--sidebar-width", `${next}px`);
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    if (draggedWidth.current === null) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setWidth(draggedWidth.current);
    draggedWidth.current = null;
    document.body.style.userSelect = "";
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const next: Record<string, number> = {
      ArrowLeft: width - KEYBOARD_STEP,
      ArrowRight: width + KEYBOARD_STEP,
      Home: SIDEBAR_WIDTH_MIN,
      End: SIDEBAR_WIDTH_MAX,
    };
    const target = next[event.key];
    if (target === undefined) return;
    event.preventDefault();
    setWidth(target);
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: <hr> tidak bisa difokus dan digeser; ini pola ARIA "window splitter"
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={shellStrings.resizeSidebar}
      aria-valuemin={SIDEBAR_WIDTH_MIN}
      aria-valuemax={SIDEBAR_WIDTH_MAX}
      aria-valuenow={width}
      tabIndex={0}
      className="group absolute inset-y-0 -right-1 z-10 hidden w-2 cursor-col-resize touch-none outline-none md:block"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishDrag}
      onPointerCancel={finishDrag}
      onDoubleClick={() => setWidth(SIDEBAR_WIDTH_DEFAULT)}
      onKeyDown={handleKeyDown}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-brand opacity-0 transition-opacity duration-120 ease-snappy group-hover:opacity-100 group-focus-visible:opacity-100 group-active:opacity-100"
      />
    </div>
  );
}
