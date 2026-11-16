import { comboText, GLOBAL_SHORTCUTS } from "@/features/shortcuts/shortcuts";

export const shellStrings = {
  sidebarLabel: "Navigasi",
  collapseSidebar: "Tutup sidebar",
  expandSidebar: "Buka sidebar",
  sidebarShortcut: comboText(GLOBAL_SHORTCUTS.toggleSidebar),
  resizeSidebar: "Ubah lebar sidebar",
  home: "Beranda",
  pagesNavLabel: "Menu",
  breadcrumbLabel: "Lokasi",
  userMenu: "Menu akun",
  theme: "Tema",
  themeLight: "Terang",
  themeDark: "Gelap",
  themeSystem: "Ikuti sistem",
  logout: "Keluar",
  roles: {
    owner: "Pemilik",
    admin: "Admin",
    member: "Anggota",
  },
} as const;
