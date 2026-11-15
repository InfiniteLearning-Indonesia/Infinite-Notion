import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ChevronsUpDown, LogOut } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/features/auth/auth-client";
import type { Me } from "@/features/auth/me";
import { clearLocalDocuments } from "@/features/editor/constants";
import { parseTheme, useThemeStore } from "@/features/theme/theme";
import { shellStrings } from "./strings";

/** "Alya Putri Rahma" → "AP". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? "");
  return letters.join("") || "?";
}

export function UserMenu({ me }: { me: Me }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useThemeStore((state) => state.theme);
  const setTheme = useThemeStore((state) => state.setTheme);

  async function handleLogout() {
    // Walau permintaan logout gagal (mis. offline), data lokal tetap dibuang dan user
    // dibawa ke halaman masuk; guard di sana menanyakan ulang status sesi ke server.
    await signOut().catch(() => {});
    queryClient.clear();
    // Isi halaman yang tersimpan di perangkat ini ikut dibuang.
    await clearLocalDocuments();
    await router.navigate({ to: "/login" });
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={shellStrings.userMenu}
        className="flex h-10 w-full items-center gap-2 rounded-lg px-2 text-left text-sm outline-none transition-colors duration-120 ease-snappy hover:bg-sidebar-accent focus-visible:ring-3 focus-visible:ring-ring/50 data-popup-open:bg-sidebar-accent"
      >
        <Avatar className="size-6">
          {me.user.image ? (
            <AvatarImage src={me.user.image} alt="" referrerPolicy="no-referrer" />
          ) : null}
          <AvatarFallback className="text-[0.625rem]">{initialsOf(me.user.name)}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1 truncate font-medium">{me.user.name}</span>
        <ChevronsUpDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent side="top" align="start" className="min-w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
            <span className="truncate font-medium text-foreground text-sm">{me.user.name}</span>
            <span className="truncate">{me.user.email}</span>
            <span>{shellStrings.roles[me.role]}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>{shellStrings.theme}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={theme}
            onValueChange={(value) => setTheme(parseTheme(value))}
          >
            <DropdownMenuRadioItem value="light">{shellStrings.themeLight}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">{shellStrings.themeDark}</DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">{shellStrings.themeSystem}</DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={handleLogout}>
          <LogOut aria-hidden="true" />
          {shellStrings.logout}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
