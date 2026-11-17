import { describe, expect, it } from "vitest";
import { COVER_URL_MAX_LENGTH, parseCoverLink } from "./cover-link";
import { pageStrings } from "./strings";

describe("parseCoverLink", () => {
  it("menerima tautan https dan merapikan spasi di tepi", () => {
    expect(parseCoverLink("  https://contoh.id/gambar.png  ")).toEqual({
      ok: true,
      url: "https://contoh.id/gambar.png",
    });
  });

  it("menolak isian kosong", () => {
    expect(parseCoverLink("   ")).toEqual({ ok: false, error: pageStrings.errors.coverLinkEmpty });
  });

  it("menolak yang bukan tautan", () => {
    expect(parseCoverLink("gambar saya")).toEqual({
      ok: false,
      error: pageStrings.errors.coverLinkInvalid,
    });
  });

  it("menolak selain https, termasuk http dan javascript:", () => {
    for (const input of [
      "http://contoh.id/a.png",
      "javascript:alert(1)",
      "data:image/png;base64,AA",
    ]) {
      expect(parseCoverLink(input)).toEqual({
        ok: false,
        error: pageStrings.errors.coverLinkNotHttps,
      });
    }
  });

  it("menolak tautan yang lebih panjang dari batas backend", () => {
    const long = `https://contoh.id/${"a".repeat(COVER_URL_MAX_LENGTH)}`;
    expect(parseCoverLink(long)).toEqual({ ok: false, error: pageStrings.errors.coverLinkTooLong });
  });
});
