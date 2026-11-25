---
name: infinite-notion-design
description: Design system Infinite Notion. Baca sebelum membuat atau mengubah UI apa pun di repo frontend (komponen, halaman, CSS, warna, tipografi, layout, animasi, state interaksi).
---

# Design system Infinite Notion

Infinite Notion adalah alat kerja internal ala Notion. Tampilannya tenang, padat, dan cepat: konten jadi pusat perhatian, antarmuka mundur ke belakang. Jangan membuat tampilan yang mencolok, dekoratif, atau "unik"; ukuran keberhasilannya adalah terasa mulus dipakai seharian.

Sumber token: `src/styles/globals.css`. Jika dokumen ini dan file itu berbeda, perbaiki salah satunya supaya sama; jangan dibiarkan.

## 1. Warna

Brand Infinite Learning: **hitam, putih, dan ungu `#8a3dff` sebagai aksen.**

| Peran | Token | Light | Dark |
|---|---|---|---|
| Latar halaman | `bg-background` | putih | hampir hitam |
| Teks utama | `text-foreground` | hampir hitam | hampir putih |
| Teks sekunder | `text-muted-foreground` | abu-abu | abu-abu terang |
| Tombol utama | `bg-primary text-primary-foreground` | hitam, teks putih | putih, teks hitam |
| Latar hover / item terpilih | `bg-accent`, `bg-muted` | abu-abu sangat terang | abu-abu gelap |
| Garis | `border-border` | abu-abu terang | putih 10% |
| Bahaya | `text-destructive`, `bg-destructive/10` | merah (sedikit lebih gelap dari shadcn, supaya lolos kontras) | merah terang |
| Aksen brand | `bg-brand`, `border-brand`, `ring-brand`, `outline-brand` | ungu | ungu |
| Aksen brand lembut | `bg-brand-soft` | ungu 14% | ungu 22% |

`--accent` milik shadcn adalah latar hover netral, **bukan** warna brand. Warna brand ada di `--brand`.

### Aturan ungu

1. **Ungu tidak pernah menjadi warna teks.** Tidak untuk judul, isi, label, ikon-teks, maupun link.
2. Ungu dipakai untuk: focus ring, indikator item aktif (misalnya garis di kiri item sidebar), state checked (checkbox, switch, radio), highlight seleksi teks, garis penanda drag-and-drop, progress, badge atau dot kecil, cursor kolaborator.
3. Teks di atas latar ungu selalu **putih** (`text-white`); kontrasnya sekitar 5:1.
4. Link memakai warna teks biasa dengan garis bawah: `underline underline-offset-4`. Di dalam editor, gaya link bawaan BlockNote (biru browser) harus ditimpa dengan aturan yang sama.
5. Ungu adalah aksen: dalam satu layar, luas area ungu harus kecil. Jangan membuat tombol utama, header, atau latar besar berwarna ungu.

Aturan nomor 1 dijaga otomatis: `--brand` tidak didaftarkan sebagai `--color-*` di `@theme`, dan `bun run lint` menjalankan `scripts/check-brand.ts` yang menolak `text-brand`, `text-[#8a3dff]`, `text-[var(--brand)]`, serta `color: var(--brand)`. Jangan mengakali pemeriksaan itu.

Selalu pakai token. Jangan menulis warna hex atau `oklch()` langsung di komponen.

## 2. Tipografi

Font: **Inter Variable** (`font-sans`), di-host sendiri, dengan optical size otomatis. Tidak ada font kedua.

| Pemakaian | Kelas | Ukuran |
|---|---|---|
| Judul halaman (editor) | `text-4xl font-bold tracking-tight` | 36px |
| Heading 1 di dokumen | `text-3xl font-bold tracking-tight` | 30px |
| Heading 2 di dokumen | `text-2xl font-semibold tracking-tight` | 24px |
| Heading 3 di dokumen | `text-xl font-semibold` | 20px |
| Isi dokumen | `text-base leading-relaxed` | 16px |
| Judul dialog / kartu | `text-xl font-semibold tracking-tight` | 20px |
| Teks antarmuka (sidebar, menu, tombol, form) | `text-sm` | 14px |
| Keterangan, label kecil, shortcut | `text-xs text-muted-foreground` | 12px |

- Weight yang dipakai: 400 (isi), 500 (item antarmuka yang ditekankan), 600 (heading kecil), 700 (judul). Hindari weight lain.
- `tracking-tight` hanya untuk teks 20px ke atas.
- Jangan memakai huruf kapital semua untuk label; pakai kapital di awal kalimat saja.
- Angka di tabel atau penghitung: `tabular-nums`.

## 3. Layout dan kepadatan

Spasi mengikuti grid 4px (skala Tailwind bawaan). Pakai `gap-*`, bukan margin antar-saudara.

| Elemen | Nilai | Token |
|---|---|---|
| Lebar sidebar bawaan | 240px | `--sidebar-width` |
| Batas resize sidebar | 200–480px | `--sidebar-width-min`, `--sidebar-width-max` |
| Tinggi topbar | 44px | `--topbar-height` |
| Tinggi baris item sidebar dan menu | 28px | `--row-height` |
| Jarak antar-baris di daftar halaman | 2px (satu slot = 30px) | `NAV_ROW_SIZE` di `features/sidebar/page-nav.tsx` |
| Indentasi per tingkat di tree halaman | 12px | `ROW_INDENT` di `features/sidebar/page-row.tsx` |
| Lebar maksimum konten dokumen | 712px, di tengah | `--content-max-width` |
| Padding samping konten | 24px (`px-6`), 96px di layar lebar | |
| Radius | `rounded-md` kontrol kecil, `rounded-lg` tombol dan input, `rounded-xl` kartu dan dialog | `--radius` |

- Tinggi kontrol: 28px (`h-7`) di area padat seperti sidebar dan toolbar, 32px (`h-8`) bawaan, 36px (`h-9`) untuk aksi utama di form.
- Ikon: lucide, 16px (`size-4`) di antarmuka, 14px di kontrol kecil. Ikon mengikuti warna teks di sekitarnya.
- Pemisah memakai garis 1px `border-border` atau jarak, bukan bayangan. Bayangan hanya untuk elemen yang melayang (popover, menu, dialog).
- Sidebar memakai `bg-sidebar`, sedikit berbeda dari latar konten.
- Baris di daftar halaman sidebar tingginya tetap. Virtualisasi dan drag-and-drop bergantung pada itu; isi yang lebih panjang dipotong dengan `truncate`, bukan dibuat turun baris.
- Tombol aksi baris (menu, tambah anak) baru tampil saat baris di-hover, difokus, atau menunya terbuka; di layar sentuh selalu tampil.
- Penanda tempat jatuh saat menyeret: garis 2px `bg-brand` di antara baris, atau latar `bg-brand-soft` pada baris yang akan menjadi induk.

### Editor dokumen

- Kolom isi sejajar dengan judul halaman; pegangan blok (tambah, seret) muncul di gutter kiri saat blok di-hover.
- Gaya isi dokumen diatur di `src/features/editor/editor.css`, bukan lewat kelas utilitas: skala judul mengikuti tabel tipografi, tautan memakai warna teks dengan garis bawah, blok terpilih memakai aksen brand transparan.
- Animasi bawaan BlockNote pada ukuran huruf dan margin dimatikan.
- Cursor kolaborator dan lingkar avatarnya memakai warna dari `src/features/editor/palette.ts`; label namanya selalu berteks putih. Warna baru di palet harus punya kontras minimal 4.5:1 terhadap putih.
- Status simpan di topbar selalu berupa ikon dan teks ("Tersimpan", "Menyimpan…", "Offline"), tidak pernah warna saja.

## 4. Motion

Gerak dipakai untuk menjelaskan perubahan, bukan menghias.

- Durasi: `duration-120` untuk hover dan press, `duration-160` untuk popover dan menu, `duration-200` untuk panel dan sidebar. Tidak ada animasi antarmuka di atas 200 ms.
- Kurva: `ease-snappy`.
- Hanya menganimasikan `transform` dan `opacity`. Jangan menganimasikan `width`, `height`, `top`, `left`, atau `margin`; untuk membuka-tutup sidebar pakai `transform` atau grid.
- Tidak ada animasi saat halaman pertama kali dimuat, dan tidak ada animasi yang berulang terus.
- `prefers-reduced-motion` sudah ditangani global di `globals.css`; jangan menimpanya.
- Khusus `/login`, sapuan cahaya dekoratif boleh berjalan selama 3 detik, sekali saat halaman tampil. Gerak memakai `transform` dan `opacity` pada lapisan latar. Saat Reduce Motion aktif, lapisan langsung tampil di posisi akhir. Kartu dan tombol siap digunakan sejak awal.

## 5. Interaksi

- **Optimistic.** Setiap aksi metadata (buat, ubah nama, pindah, hapus, favorit) langsung mengubah tampilan, lalu dikirim ke server. Jika gagal: kembalikan keadaan dan tampilkan toast.
- **Tanpa spinner** untuk aksi yang biasanya selesai di bawah 300 ms. Skeleton hanya untuk muatan pertama; data yang sudah pernah dimuat ditampilkan dari cache dulu.
- **Keyboard-first.** Semua aksi utama punya shortcut, semua elemen interaktif bisa dicapai dengan Tab, dan focus ring (ungu) selalu terlihat. Jangan menghapus `outline` tanpa pengganti. Shortcut global didefinisikan di `src/features/shortcuts/shortcuts.ts` dan ditampilkan di dialog "Pintasan keyboard" (Ctrl+/); tulis kombinasi tombol dengan komponen `Kbd`. Jangan memakai kombinasi milik browser.
- Dialog yang dibuka dari mana saja (pencarian, pintasan) mengembalikan fokus ke tempat semula saat ditutup. Saat dibuka, fokus jangan mendarat di area gulir yang menampilkan bingkai fokus besar.
- State yang wajib ada pada elemen interaktif: hover, focus-visible, active, disabled. Hover memakai `bg-accent` atau `bg-muted`, bukan perubahan warna teks.
- Target sentuh minimal 28×28px.
- Aksi yang merusak (hapus permanen) meminta konfirmasi; aksi yang bisa dibatalkan (pindah ke trash) tidak, cukup toast dengan tombol "Urungkan".

## 6. Komponen

1. Cek dulu `src/components/ui/`. Jika komponennya sudah ada, pakai itu.
2. Jika belum ada, tambahkan dari shadcn: `bunx shadcn@latest add <nama>`. Project ini memakai gaya `base-nova` dengan **Base UI** (`@base-ui/react`), sama dengan yang dipakai BlockNote. Jangan menambahkan Radix.
3. Baru buat komponen sendiri jika shadcn tidak punya. Susun dari primitive Base UI dan token di atas.
4. Gabungkan kelas dengan `cn()` dari `@/lib/utils`. Varian komponen memakai `cva`.
5. Komponen untuk satu fitur tinggal di `src/features/<fitur>/`; yang dipakai lintas fitur di `src/components/`.

## 7. Teks antarmuka

- Bahasa Indonesia, kalimat pendek, sapaan "kamu".
- String tidak ditulis langsung di JSX. Kumpulkan di `strings.ts` milik fiturnya (contoh: `src/features/auth/strings.ts`).
- Tombol memakai kata kerja: "Simpan", "Hapus", "Masuk dengan Google".
- Pesan error menyebut apa yang terjadi dan apa yang bisa dilakukan, tanpa kode teknis.

## 8. Aksesibilitas

- Kontras teks minimal 4.5:1, elemen antarmuka non-teks minimal 3:1. Token bawaan sudah memenuhi, termasuk `text-muted-foreground` di atas `bg-accent`/`bg-muted`; periksa ulang jika menumpuk transparansi (misalnya `text-muted-foreground/60`). E2E `polish.spec.ts` memeriksa ini dengan axe di tema terang dan gelap.
- Ikon pada baris kepala halaman, emoji, dan gambar dekoratif diberi `aria-hidden` atau `alt=""`. Tombol yang teksnya terlihat memakai teks itu sebagai namanya (tambahkan `sr-only` bila perlu konteks), bukan `aria-label` yang berbeda dari teks yang terlihat.
- Tombol berisi ikon saja wajib punya `aria-label`. Ikon dekoratif diberi `aria-hidden="true"`.
- Pakai elemen semantik (`button`, `a`, `nav`, `main`, heading berurutan) sebelum ARIA.
- Status tidak boleh disampaikan dengan warna saja; sertakan ikon atau teks.

## 9. Sebelum selesai

- [ ] Tampil benar di light dan dark mode.
- [ ] Tidak ada warna hex di komponen, dan tidak ada teks ungu (`bun run lint` lolos).
- [ ] Bisa dipakai penuh dengan keyboard; focus ring terlihat.
- [ ] Gerak memakai `transform` dan `opacity`. Durasi maksimal 200 ms, dengan pengecualian sapuan cahaya login pada bagian 4.
- [ ] Semua string ada di `strings.ts` dan berbahasa Indonesia.
- [ ] Lebar 360px (ponsel) tidak rusak, walau target utamanya desktop.
