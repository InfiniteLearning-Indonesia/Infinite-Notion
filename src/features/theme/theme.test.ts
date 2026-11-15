import { beforeEach, describe, expect, it } from "vitest";
import { parseTheme, resolveTheme, THEME_STORAGE_KEY, useThemeStore } from "./theme";

describe("parseTheme", () => {
  it.each(["light", "dark", "system"] as const)("menerima %s", (value) => {
    expect(parseTheme(value)).toBe(value);
  });

  it.each([null, undefined, "", "Dark", "ungu", 1])("nilai tak dikenal menjadi system: %s", (v) => {
    expect(parseTheme(v)).toBe("system");
  });
});

describe("resolveTheme", () => {
  it("light dan dark tidak bergantung pada sistem", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("system mengikuti preferensi sistem", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

describe("useThemeStore.setTheme", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("memasang kelas dark dan menyimpan pilihan sebagai string polos", () => {
    useThemeStore.getState().setTheme("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    // Skrip di index.html membaca nilai ini apa adanya, jadi formatnya tidak boleh berubah.
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(useThemeStore.getState().theme).toBe("dark");
  });

  it("melepas kelas dark saat pindah ke light", () => {
    useThemeStore.getState().setTheme("dark");
    useThemeStore.getState().setTheme("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });
});
