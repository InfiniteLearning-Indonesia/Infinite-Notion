export const pageStrings = {
  untitled: "Tanpa judul",
  titleLabel: "Judul halaman",
  bodyPlaceholder: "Isi halaman akan bisa diedit di sini setelah editor terpasang.",
  newPage: "Halaman baru",
  addChild: "Tambah halaman di dalamnya",
  moreActions: "Aksi lainnya",
  rename: "Ubah nama",
  renameLabel: "Nama halaman",
  addFavorite: "Tambahkan ke favorit",
  removeFavorite: "Hapus dari favorit",
  delete: "Pindahkan ke sampah",
  expand: "Buka daftar halaman di dalamnya",
  collapse: "Tutup daftar halaman di dalamnya",

  sectionFavorites: "Favorit",
  sectionPages: "Halaman",
  pagesEmpty: "Belum ada halaman.",
  pagesLoadFailed: "Daftar halaman gagal dimuat.",
  retry: "Coba lagi",
  pagesLoading: "Memuat halaman",

  movedToTrash: "Halaman dipindahkan ke sampah",
  undo: "Urungkan",

  missingTitle: "Halaman tidak ditemukan",
  missingBody: "Halaman ini sudah dihapus, atau alamat yang kamu buka salah.",
  backToHome: "Kembali ke beranda",

  trash: "Sampah",
  trashTitle: "Sampah",
  trashDescription: (days: number) =>
    `Halaman di sini dihapus permanen setelah ${days} hari. Halaman di dalamnya ikut dikembalikan atau dihapus.`,
  trashEmpty: "Sampah kosong.",
  trashLoadFailed: "Isi sampah gagal dimuat.",
  restore: "Pulihkan",
  deletePermanently: "Hapus permanen",
  deletedOn: (date: string) => `Dihapus ${date}`,
  confirmDeleteTitle: "Hapus permanen?",
  confirmDeleteBody: (title: string) =>
    `"${title}" dan semua halaman di dalamnya akan hilang selamanya. Tindakan ini tidak bisa diurungkan.`,
  cancel: "Batal",

  recentPages: "Terakhir diubah",

  errors: {
    network: "Server tidak terjangkau. Periksa koneksimu.",
    create: "Halaman gagal dibuat. Coba lagi.",
    rename: "Nama halaman gagal disimpan. Coba lagi.",
    move: "Halaman gagal dipindahkan. Coba lagi.",
    moveCycle: "Halaman tidak bisa dipindah ke dalam dirinya sendiri.",
    delete: "Halaman gagal dipindahkan ke sampah. Coba lagi.",
    restore: "Halaman gagal dipulihkan. Coba lagi.",
    deletePermanently: "Halaman gagal dihapus permanen. Coba lagi.",
    favorite: "Favorit gagal disimpan. Coba lagi.",
    inTrash: "Halaman ini sudah ada di sampah.",
  },
} as const;

/** Lama halaman bertahan di sampah; harus sama dengan TRASH_RETENTION_DAYS di backend. */
export const TRASH_RETENTION_DAYS = 30;
