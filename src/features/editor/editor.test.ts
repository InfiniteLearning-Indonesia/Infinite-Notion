import { beforeEach, describe, expect, it, vi } from "vitest";
import { documentNameOf, LOCAL_DOCUMENT_PREFIX, localDocumentName } from "./constants";
import { CURSOR_COLORS, cursorColor } from "./palette";
import { requestEditorFocus, resetPresence, usePresenceStore } from "./presence-store";

const PAGE_ID = "019a0000-0000-7000-8000-00000000000a";

describe("nama dokumen", () => {
  it("nama di server collab dan di perangkat mengikuti ID halaman", () => {
    expect(documentNameOf(PAGE_ID)).toBe(`page.${PAGE_ID}`);
    expect(localDocumentName(PAGE_ID)).toBe(`${LOCAL_DOCUMENT_PREFIX}${PAGE_ID}`);
  });
});

describe("cursorColor", () => {
  it("ID yang sama selalu mendapat warna yang sama, dari palet", () => {
    const color = cursorColor(PAGE_ID);
    expect(cursorColor(PAGE_ID)).toBe(color);
    expect(CURSOR_COLORS).toContain(color);
  });

  it("banyak user tersebar ke seluruh palet", () => {
    const used = new Set(
      Array.from({ length: 200 }, (_, index) =>
        cursorColor(`019a0000-0000-7000-8000-${String(index).padStart(12, "0")}`),
      ),
    );
    expect(used.size).toBe(CURSOR_COLORS.length);
  });

  it("ungu brand ada di palet, dan semua warna berupa hex enam digit", () => {
    expect(CURSOR_COLORS[0]).toBe("#8a3dff");
    for (const color of CURSOR_COLORS) expect(color).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("fokus ke editor", () => {
  beforeEach(() => resetPresence());

  it("langsung memindahkan fokus jika editor sudah terpasang", () => {
    const focus = vi.fn();
    usePresenceStore.setState({ focusEditor: focus });
    requestEditorFocus();
    expect(focus).toHaveBeenCalledOnce();
    expect(usePresenceStore.getState().focusRequested).toBe(false);
  });

  it("mengingat permintaan jika editor belum terpasang", () => {
    requestEditorFocus();
    expect(usePresenceStore.getState().focusRequested).toBe(true);
  });
});

describe("resetPresence", () => {
  it("tidak menimpa status milik editor halaman lain", () => {
    usePresenceStore.setState({ pageId: "halaman-baru", status: "saved" });
    resetPresence("halaman-lama");
    expect(usePresenceStore.getState()).toMatchObject({ pageId: "halaman-baru", status: "saved" });

    resetPresence("halaman-baru");
    expect(usePresenceStore.getState()).toMatchObject({ pageId: null, status: "offline" });
  });
});
