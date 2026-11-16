/** Aksi yang punya shortcut global (berlaku di mana pun selama shell terpasang). */
export type ShortcutId = "search" | "newPage" | "toggleSidebar" | "showShortcuts";

/**
 * Kombinasi tombol. `mod` berarti Ctrl (atau Cmd di macOS). Tombol utamanya dicocokkan
 * lewat `event.code` (posisi fisik tombol, tidak terpengaruh Alt/Option yang di macOS
 * mengubah karakter yang dihasilkan) atau lewat karakternya (`event.key`, untuk tata letak
 * keyboard yang menaruh tombol itu di posisi lain).
 */
export type Combo = {
  code: string;
  /** Label tombol utama untuk ditampilkan. */
  label: string;
  mod?: boolean;
  alt?: boolean;
  shift?: boolean;
};

/**
 * Shortcut global. Semuanya dipilih supaya tidak menimpa shortcut browser: Ctrl+N (jendela
 * baru), Ctrl+T, Ctrl+W, dan Ctrl+P tidak dipakai.
 */
export const GLOBAL_SHORTCUTS: Record<ShortcutId, Combo> = {
  search: { code: "KeyK", label: "K", mod: true },
  newPage: { code: "KeyN", label: "N", mod: true, alt: true },
  toggleSidebar: { code: "Backslash", label: "\\", mod: true },
  showShortcuts: { code: "Slash", label: "/", mod: true },
};

export function isApplePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
}

type KeyLike = Pick<
  KeyboardEvent,
  "code" | "key" | "ctrlKey" | "metaKey" | "altKey" | "shiftKey" | "isComposing"
>;

/** Benar jika `event` adalah kombinasi `combo`, tanpa tombol pengubah tambahan. */
export function matchesCombo(event: KeyLike, combo: Combo): boolean {
  if (event.isComposing) return false;
  const sameKey =
    event.code === combo.code || event.key.toLowerCase() === combo.label.toLowerCase();
  if (!sameKey) return false;
  const mod = event.ctrlKey || event.metaKey;
  return (
    mod === Boolean(combo.mod) &&
    event.altKey === Boolean(combo.alt) &&
    event.shiftKey === Boolean(combo.shift)
  );
}

/** Tombol-tombol sebuah kombinasi untuk ditampilkan, misalnya ["Ctrl", "Alt", "N"]. */
export function comboKeys(combo: Combo, apple = isApplePlatform()): string[] {
  const keys: string[] = [];
  if (combo.mod) keys.push(apple ? "⌘" : "Ctrl");
  if (combo.alt) keys.push(apple ? "⌥" : "Alt");
  if (combo.shift) keys.push(apple ? "⇧" : "Shift");
  keys.push(combo.label);
  return keys;
}

/** Kombinasi sebagai satu teks, untuk tooltip: "Ctrl+K" atau "⌘K". */
export function comboText(combo: Combo, apple = isApplePlatform()): string {
  return comboKeys(combo, apple).join(apple ? "" : "+");
}
