import type { CSSProperties } from "react";
import { Toaster as Sonner, type ToasterProps } from "sonner";
import { useThemeStore } from "@/features/theme/theme";

/** Tempat semua toast muncul. Dipasang sekali di root; pemanggil memakai `toast()` dari sonner. */
function Toaster(props: ToasterProps) {
  const theme = useThemeStore((state) => state.theme);
  return (
    <Sonner
      theme={theme}
      position="bottom-right"
      // Warna mengikuti token aplikasi, bukan palet bawaan sonner.
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as CSSProperties
      }
      {...props}
    />
  );
}

export { Toaster };
