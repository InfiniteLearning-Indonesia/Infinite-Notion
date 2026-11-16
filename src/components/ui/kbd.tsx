import { cn } from "cn";
import type * as React from "react";

/** Satu tombol keyboard, untuk menuliskan shortcut. */
function Kbd({ className, ...props }: React.ComponentProps<"kbd">) {
  return (
    <kbd
      data-slot="kbd"
      className={cn(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-muted px-1 font-medium font-sans text-[0.6875rem] text-foreground/70",
        className,
      )}
      {...props}
    />
  );
}

/** Kombinasi tombol, misalnya Ctrl + K. */
function KbdGroup({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="kbd-group"
      className={cn("inline-flex items-center gap-0.5", className)}
      {...props}
    />
  );
}

export { Kbd, KbdGroup };
