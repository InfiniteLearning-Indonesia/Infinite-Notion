import { useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Gambar cover halaman, dipakai di halaman aplikasi dan di link view.
 *
 * Dekoratif (isi halaman tidak bergantung padanya), jadi `alt` kosong. Tanpa Referer, supaya
 * situs asal gambar dari tautan luar tidak tahu halaman mana yang memakainya. Jika gambarnya
 * gagal dimuat (misalnya tautan luar sudah mati), yang tampil hanya latar polos, bukan ikon
 * gambar rusak milik browser.
 */
export function CoverImage({ src }: { src: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  return (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      data-page-cover=""
      onError={() => setBroken(src)}
      className={cn("size-full object-cover", broken === src && "invisible")}
    />
  );
}
