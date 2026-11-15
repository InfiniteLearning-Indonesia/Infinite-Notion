import { beforeEach, describe, expect, it } from "vitest";
import {
  clampSidebarWidth,
  SIDEBAR_WIDTH_DEFAULT,
  SIDEBAR_WIDTH_MAX,
  SIDEBAR_WIDTH_MIN,
  useSidebarStore,
} from "./sidebar-store";
import { initialsOf } from "./user-menu";

describe("clampSidebarWidth", () => {
  it("membiarkan nilai di dalam batas", () => {
    expect(clampSidebarWidth(300)).toBe(300);
  });

  it("membatasi ke minimum dan maksimum", () => {
    expect(clampSidebarWidth(50)).toBe(SIDEBAR_WIDTH_MIN);
    expect(clampSidebarWidth(9999)).toBe(SIDEBAR_WIDTH_MAX);
  });

  it("membulatkan dan menolak nilai yang bukan angka", () => {
    expect(clampSidebarWidth(250.6)).toBe(251);
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_WIDTH_DEFAULT);
    expect(clampSidebarWidth(Number.POSITIVE_INFINITY)).toBe(SIDEBAR_WIDTH_DEFAULT);
  });
});

describe("useSidebarStore", () => {
  beforeEach(() => {
    useSidebarStore.setState({ width: SIDEBAR_WIDTH_DEFAULT, collapsed: false });
  });

  it("setWidth selalu menyimpan lebar yang sudah dibatasi", () => {
    useSidebarStore.getState().setWidth(10);
    expect(useSidebarStore.getState().width).toBe(SIDEBAR_WIDTH_MIN);
  });

  it("toggle membolak-balik status dilipat", () => {
    useSidebarStore.getState().toggle();
    expect(useSidebarStore.getState().collapsed).toBe(true);
    useSidebarStore.getState().toggle();
    expect(useSidebarStore.getState().collapsed).toBe(false);
  });

  it("menyimpan lebar dan status ke localStorage", () => {
    useSidebarStore.getState().setWidth(320);
    useSidebarStore.getState().setCollapsed(true);
    const saved = JSON.parse(window.localStorage.getItem("infinite-notion:sidebar") ?? "{}");
    expect(saved.state).toEqual({ width: 320, collapsed: true });
  });
});

describe("initialsOf", () => {
  it.each([
    ["Alya Putri Rahma", "AP"],
    ["budi", "B"],
    ["  siti   nurhaliza ", "SN"],
    ["", "?"],
  ])("%s → %s", (name, expected) => {
    expect(initialsOf(name)).toBe(expected);
  });
});
