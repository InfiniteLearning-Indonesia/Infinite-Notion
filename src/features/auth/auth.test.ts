import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./redirect";
import { authStrings, loginErrorMessage } from "./strings";

describe("safeRedirectPath", () => {
  it.each([
    ["/", "/"],
    ["/p/abc", "/p/abc"],
    ["/p/abc?tab=1#judul", "/p/abc?tab=1#judul"],
  ])("menerima path di dalam aplikasi: %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    "//situs-jahat.example",
    "/\\situs-jahat.example",
    "https://situs-jahat.example/",
    "javascript:alert(1)",
    "p/abc",
    "",
  ])("menolak tujuan di luar aplikasi: %s", (input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });

  it.each(["/login", "/login?error=x", "/login/apa"])(
    "tidak pernah mengembalikan ke halaman masuk: %s",
    (input) => {
      expect(safeRedirectPath(input)).toBe("/");
    },
  );

  it.each([undefined, null, 42, {}, ["/p"]])("menolak nilai yang bukan string: %s", (input) => {
    expect(safeRedirectPath(input)).toBe("/");
  });
});

describe("loginErrorMessage", () => {
  it("tidak ada pesan jika tidak ada kode", () => {
    expect(loginErrorMessage(undefined)).toBeUndefined();
    expect(loginErrorMessage("")).toBeUndefined();
  });

  it("menerjemahkan kode yang dikenal", () => {
    expect(loginErrorMessage("email_not_allowed")).toBe(authStrings.errors.email_not_allowed);
    expect(loginErrorMessage("email_not_verified")).toBe(authStrings.errors.email_not_verified);
    expect(loginErrorMessage("access_denied")).toBe(authStrings.errors.access_denied);
  });

  it("kode tak dikenal mendapat pesan umum, bukan kode mentahnya", () => {
    expect(loginErrorMessage("state_mismatch")).toBe(authStrings.errors.fallback);
    expect(loginErrorMessage("<script>")).toBe(authStrings.errors.fallback);
  });
});
