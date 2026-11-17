import { describe, expect, it } from "vitest";
import { authStrings, loginErrorMessage } from "@/features/auth/strings";
import { splitEmails } from "./parse";

describe("splitEmails", () => {
  it("memisah dengan koma, titik koma, spasi, dan baris baru", () => {
    expect(splitEmails("a@contoh.id, b@contoh.id;c@contoh.id\nd@contoh.id  e@contoh.id")).toEqual([
      "a@contoh.id",
      "b@contoh.id",
      "c@contoh.id",
      "d@contoh.id",
      "e@contoh.id",
    ]);
  });

  it("mengambil alamat dari bentuk Nama <email>", () => {
    expect(splitEmails("Siti Aminah <siti@contoh.id>, Budi <budi@contoh.id>")).toEqual([
      "siti@contoh.id",
      "budi@contoh.id",
    ]);
  });

  it("membuang kosong dan duplikat (tanpa membedakan huruf besar)", () => {
    expect(splitEmails(" \n a@contoh.id , A@Contoh.id ,, \n")).toEqual(["a@contoh.id"]);
    expect(splitEmails("   ")).toEqual([]);
  });

  it("masukan yang bukan email tetap diteruskan supaya server melaporkannya", () => {
    expect(splitEmails("bukan-email, a@contoh.id")).toEqual(["bukan-email", "a@contoh.id"]);
  });
});

describe("pesan halaman masuk untuk daftar akun", () => {
  it("akun yang belum didaftarkan dan akses yang dicabut punya pesan sendiri", () => {
    expect(loginErrorMessage("account_not_registered")).toBe(
      authStrings.errors.account_not_registered,
    );
    expect(loginErrorMessage("access_revoked")).toBe(authStrings.errors.access_revoked);
  });
});
