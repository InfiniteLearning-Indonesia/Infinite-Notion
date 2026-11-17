export const accessStrings = {
  menuItem: "Kelola akses",
  title: "Kelola akses",
  description:
    "Hanya email di daftar ini yang bisa masuk ke Infinite Notion. Pemilik workspace selalu bisa masuk.",
  ownerOnly: "Halaman ini khusus pemilik workspace.",
  backToHome: "Kembali ke beranda",

  addLabel: "Tambah email",
  addPlaceholder: "nama@contoh.id, satu per baris atau dipisah koma",
  addHint: "Bisa menempel banyak email sekaligus.",
  addButton: "Tambahkan",
  added: (count: number) => `${count} email ditambahkan`,
  alreadyListed: (count: number) => `${count} email sudah ada di daftar`,
  nothingToAdd: "Tulis setidaknya satu alamat email.",
  invalid: (values: string) => `Bukan alamat email, tidak ditambahkan: ${values}`,

  count: (count: number) => `${count} akun terdaftar`,
  filterLabel: "Cari email atau nama",
  filterEmpty: "Tidak ada akun yang cocok.",
  owner: "Pemilik",
  neverSignedIn: "Belum pernah masuk",
  lastSignIn: (date: string) => `Terakhir masuk ${date}`,
  addedBy: (name: string) => `Ditambahkan oleh ${name}`,

  remove: "Hapus akses",
  removeLabel: (email: string) => `Hapus akses: ${email}`,
  removeTitle: "Hapus akses?",
  removeBody: (email: string) =>
    `${email} langsung keluar dari Infinite Notion dan tidak bisa masuk lagi sampai didaftarkan ulang. Halaman yang pernah ia buat tetap ada.`,
  removed: (email: string) => `Akses ${email} dihapus`,
  cancel: "Batal",

  loading: "Memuat daftar akun",
  loadFailed: "Daftar akun gagal dimuat.",
  retry: "Coba lagi",
  errors: {
    network: "Server tidak terjangkau. Periksa koneksimu.",
    add: "Email gagal ditambahkan. Coba lagi.",
    remove: "Akses gagal dihapus. Coba lagi.",
    cannotRemoveOwner: "Akses pemilik workspace tidak bisa dihapus.",
  },
} as const;
