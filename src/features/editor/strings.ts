export const editorStrings = {
  loading: "Memuat isi halaman",
  contentLabel: "Isi halaman",
  loadFailed: "Editor gagal dimuat. Periksa koneksimu lalu coba lagi.",
  retry: "Coba lagi",

  statusSaved: "Tersimpan",
  statusSaving: "Menyimpan…",
  statusOffline: "Offline",
  statusSavedHint: "Semua perubahan sudah tersimpan.",
  statusSavingHint: "Perubahan sedang dikirim ke server.",
  statusOfflineHint:
    "Tidak tersambung ke server. Perubahan disimpan di perangkat ini dan dikirim saat tersambung lagi.",

  collaborators: "Sedang membuka halaman ini",
  moreCollaborators: (count: number) => `${count} orang lainnya`,
} as const;
