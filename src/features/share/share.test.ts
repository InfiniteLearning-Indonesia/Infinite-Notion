import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: { apiUrl: "https://api.contoh.id", collabUrl: "wss://api.contoh.id/collab" },
}));

const { accessRemainingText, remainingAccessDays } = await import("./access-time");
const { shareStrings } = await import("./strings");
const { resolveSharedFileUrl } = await import("@/features/files/file-url");
const { shareUrl } = await import("./queries");

/** Tanggal di zona waktu perangkat (test berjalan di zona waktu apa pun). */
const local = (day: number, hour: number, minute = 0) => new Date(2026, 10, day, hour, minute);

describe("remainingAccessDays", () => {
  const expiresAt = local(24, 10); // 7 hari setelah 17 November pukul 10.00

  it("7 hari sepanjang hari password dimasukkan", () => {
    expect(remainingAccessDays(expiresAt, local(17, 10))).toBe(7);
    expect(remainingAccessDays(expiresAt, local(17, 23, 59))).toBe(7);
  });

  it("berkurang satu setiap pergantian tanggal, bukan setiap 24 jam", () => {
    expect(remainingAccessDays(expiresAt, local(18, 0, 1))).toBe(6);
    expect(remainingAccessDays(expiresAt, local(23, 23))).toBe(1);
  });

  it("0 pada hari terakhir, juga setelah lewat", () => {
    expect(remainingAccessDays(expiresAt, local(24, 0, 1))).toBe(0);
    expect(remainingAccessDays(expiresAt, local(24, 9, 59))).toBe(0);
    expect(remainingAccessDays(expiresAt, local(25, 12))).toBe(0);
  });
});

describe("accessRemainingText", () => {
  it("menyebut sisa hari, dan 'hari ini' pada hari terakhir", () => {
    const expiresAt = local(24, 10);
    expect(accessRemainingText(expiresAt, local(17, 10))).toBe(
      "Akses di perangkat ini berakhir dalam 7 hari",
    );
    expect(accessRemainingText(expiresAt, local(24, 8))).toBe(shareStrings.accessEndsToday);
  });
});

describe("resolveSharedFileUrl", () => {
  const FILE_ID = "0196f0c2-1c1e-7c3a-9d5e-2f6f3f6f3f6f";

  it("berkas unggahan dibuka lewat jalur link", () => {
    expect(resolveSharedFileUrl(`/api/files/${FILE_ID}`, "tokenRahasia_123")).toBe(
      `https://api.contoh.id/api/share/tokenRahasia_123/files/${FILE_ID}`,
    );
  });

  it("alamat lain dikembalikan apa adanya", () => {
    for (const url of ["https://situs-lain.id/a.png", "/api/files/bukan-uuid", "/api/me"]) {
      expect(resolveSharedFileUrl(url, "token")).toBe(url);
    }
  });
});

describe("shareUrl", () => {
  it("alamat link memakai origin aplikasi", () => {
    expect(shareUrl("abc", "https://notion.infinitelearning.id")).toBe(
      "https://notion.infinitelearning.id/s/abc",
    );
  });
});
