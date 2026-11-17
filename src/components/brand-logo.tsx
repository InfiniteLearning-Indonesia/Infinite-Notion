import type { CSSProperties } from "react";
import logoUrl from "@/assets/brand/logo.png";
import { cn } from "@/lib/utils";
import { commonStrings } from "./strings";

/** Perbandingan lebar dan tinggi `logo.png` (480×129). */
const LOGO_ASPECT = "480 / 129";

const maskStyle: CSSProperties = {
  aspectRatio: LOGO_ASPECT,
  maskImage: `url(${logoUrl})`,
  maskSize: "contain",
  maskRepeat: "no-repeat",
  maskPosition: "left center",
  WebkitMaskImage: `url(${logoUrl})`,
  WebkitMaskSize: "contain",
  WebkitMaskRepeat: "no-repeat",
  WebkitMaskPosition: "left center",
};

/**
 * Logo Infinite Learning di halaman masuk, sidebar, dan link view.
 *
 * File logonya putih di atas latar transparan, jadi dipakai sebagai mask: bentuknya dari gambar,
 * warnanya dari warna teks di sekitarnya (`bg-current`). Hasilnya hitam di tema terang dan putih
 * di tema gelap dari satu file. Ukurannya diatur lewat tinggi (`h-*`); lebar mengikuti rasio.
 * Sumber aslinya `logo-white-og.png`; `logo.png` adalah versi yang dipotong dan diperkecil.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label={commonStrings.brandLogoLabel}
      // Mode kontras tinggi Windows menimpa warna latar; tanpa ini logonya hilang.
      className={cn("block h-7 shrink-0 bg-current forced-color-adjust-none", className)}
      style={maskStyle}
    />
  );
}
