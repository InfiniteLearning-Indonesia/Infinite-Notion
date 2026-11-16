export const fileStrings = {
  uploading: (name: string) => `Mengunggah ${name}`,
  uploaded: (name: string) => `${name} terunggah`,
  progress: (percent: number) => `${percent}%`,
  progressLabel: "Kemajuan unggahan",

  errors: {
    tooLarge: (maxMb: number) => `Berkas terlalu besar. Ukuran paling besar ${maxMb} MB.`,
    empty: "Berkas ini kosong, jadi tidak diunggah.",
    network: "Unggahan gagal karena server tidak terjangkau. Periksa koneksimu lalu coba lagi.",
    rateLimited: "Terlalu banyak unggahan sekaligus. Tunggu sebentar lalu coba lagi.",
    inTrash: "Halaman ini ada di sampah, jadi tidak bisa menerima berkas.",
    generic: "Berkas gagal diunggah. Coba lagi.",
  },
} as const;
