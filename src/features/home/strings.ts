export const homeStrings = {
  greeting: (firstName: string) => `Selamat datang, ${firstName}`,
  body: "Buka halaman dari sidebar, atau mulai halaman baru.",
  empty: "Belum ada halaman di workspace ini. Mulai dengan membuat yang pertama.",
} as const;
