import { describe, expect, it } from "vitest";
import { comboKeys, comboText, GLOBAL_SHORTCUTS, matchesCombo } from "./shortcuts";

const key = (init: Partial<Parameters<typeof matchesCombo>[0]>) => ({
  code: "",
  key: "",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  isComposing: false,
  ...init,
});

describe("matchesCombo", () => {
  it("Ctrl+K dan Cmd+K sama-sama membuka pencarian", () => {
    expect(
      matchesCombo(key({ code: "KeyK", key: "k", ctrlKey: true }), GLOBAL_SHORTCUTS.search),
    ).toBe(true);
    expect(
      matchesCombo(key({ code: "KeyK", key: "k", metaKey: true }), GLOBAL_SHORTCUTS.search),
    ).toBe(true);
  });

  it("tombol pengubah tambahan membuatnya tidak cocok", () => {
    const search = GLOBAL_SHORTCUTS.search;
    expect(matchesCombo(key({ code: "KeyK", key: "k" }), search)).toBe(false);
    expect(
      matchesCombo(key({ code: "KeyK", key: "K", ctrlKey: true, shiftKey: true }), search),
    ).toBe(false);
    expect(matchesCombo(key({ code: "KeyK", key: "k", ctrlKey: true, altKey: true }), search)).toBe(
      false,
    );
  });

  it("halaman baru butuh Ctrl+Alt+N, bukan Ctrl+N milik browser", () => {
    const newPage = GLOBAL_SHORTCUTS.newPage;
    expect(
      matchesCombo(key({ code: "KeyN", key: "n", ctrlKey: true, altKey: true }), newPage),
    ).toBe(true);
    expect(matchesCombo(key({ code: "KeyN", key: "n", ctrlKey: true }), newPage)).toBe(false);
  });

  it("di macOS, Option mengubah karakter tetapi posisi tombolnya tetap dikenali", () => {
    expect(
      matchesCombo(
        key({ code: "KeyN", key: "˜", metaKey: true, altKey: true }),
        GLOBAL_SHORTCUTS.newPage,
      ),
    ).toBe(true);
  });

  it("tata letak yang menaruh tombol di posisi lain dikenali lewat karakternya", () => {
    expect(
      matchesCombo(
        key({ code: "IntlBackslash", key: "\\", ctrlKey: true }),
        GLOBAL_SHORTCUTS.toggleSidebar,
      ),
    ).toBe(true);
  });

  it("ketikan saat menyusun karakter (IME) diabaikan", () => {
    expect(
      matchesCombo(
        key({ code: "KeyK", key: "k", ctrlKey: true, isComposing: true }),
        GLOBAL_SHORTCUTS.search,
      ),
    ).toBe(false);
  });

  it("tidak ada shortcut global yang menimpa shortcut browser yang umum", () => {
    const reserved = ["KeyN", "KeyT", "KeyW", "KeyP", "KeyR", "KeyL", "KeyF"];
    for (const combo of Object.values(GLOBAL_SHORTCUTS)) {
      const plainMod = combo.mod && !combo.alt && !combo.shift;
      expect(plainMod && reserved.includes(combo.code), combo.code).toBeFalsy();
    }
  });
});

describe("comboKeys dan comboText", () => {
  it("menuliskan kombinasi untuk Windows dan Linux", () => {
    expect(comboKeys(GLOBAL_SHORTCUTS.newPage, false)).toEqual(["Ctrl", "Alt", "N"]);
    expect(comboText(GLOBAL_SHORTCUTS.search, false)).toBe("Ctrl+K");
  });

  it("menuliskan kombinasi untuk macOS", () => {
    expect(comboKeys(GLOBAL_SHORTCUTS.newPage, true)).toEqual(["⌘", "⌥", "N"]);
    expect(comboText(GLOBAL_SHORTCUTS.search, true)).toBe("⌘K");
  });
});
