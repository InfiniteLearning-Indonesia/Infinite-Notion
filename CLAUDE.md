# Infinite Notion — Frontend

SPA React untuk Infinite Notion, web app ala Notion untuk internal Infinite Learning. Backend ada di repo terpisah (`Infinite-Notion-API`), biasanya di folder sebelah: `../backend`.

Sebelum membuat atau mengubah UI, baca skill `infinite-notion-design` (`.claude/skills/infinite-notion-design/SKILL.md`).

## Perintah

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Dev server di http://localhost:5173 |
| `bun run build` | Build produksi ke `dist/` |
| `bun run lint` | Biome + penjaga aturan brand (`scripts/check-brand.ts`) |
| `bun run format` | Format dan perbaiki otomatis dengan Biome |
| `bun run typecheck` | `tsc --noEmit` |
| `bun run test` | Unit test (Vitest + Testing Library) |
| `bun run e2e` | Test end-to-end (Playwright) dengan backend sungguhan |
| `bun run api:generate` | Generate `src/lib/api/schema.d.ts` dari `../backend/openapi.json` |

Pekerjaan dianggap selesai jika `lint`, `typecheck`, dan `test` lolos. Untuk perubahan alur (login, navigasi, shell), jalankan juga `bun run e2e`.

**Bun hanya memasang paket dan menjalankan script; Vite, test, dan build tetap berjalan di Node.js.** Selalu tulis `bun run <script>`: `bun test` dan `bun build` adalah perintah bawaan Bun (test runner dan bundler miliknya), bukan script project ini. Jangan memakai `--bun`.

Setup pertama: pasang Node.js 24 dan Bun (versi di `packageManager` pada `package.json`), `bun install`, salin `.env.example` menjadi `.env`. Untuk e2e: `bunx playwright install chromium`.

## Stack

React 19, Vite, TypeScript strict, TanStack Router (file-based), TanStack Query, TanStack Virtual, Zustand, dnd-kit, Tailwind CSS v4, shadcn/ui gaya `base-nova` di atas Base UI, sonner (toast), cmdk (palet pencarian), `emojibase-data` (pemilih ikon), Inter Variable, `openapi-fetch`, client Better Auth. Editor: BlockNote 0.57 (`core`, `react`, `shadcn`) + Yjs + `@hocuspocus/provider` + `y-indexeddb`. Test aksesibilitas: `@axe-core/playwright`.

## Struktur

```
src/
  routes/            route file-based; `_app` = layout halaman yang butuh login
  routeTree.gen.ts   hasil generate plugin router; di-commit, jangan diedit
  components/ui/     komponen shadcn
  components/        komponen bersama lintas fitur (brand-logo, not-found, route-error; versi
                     `Shell*` untuk route di dalam kerangka aplikasi)
  features/
    auth/            me.ts (sesi), auth-client.ts (login/logout), login-page, redirect
    shell/           app-shell, sidebar, topbar, user-menu, resize-handle, sidebar-store,
                     overlay-store (dialog tingkat aplikasi: pencarian, pintasan)
    pages/           data dan aksi halaman: queries, cache, actions (optimistic), events (SSE),
                     tree, position, drop (proyeksi drag-and-drop), keyboard-move, tree-store,
                     favorite-order (urutan favorit), page-view, page-header (ikon dan cover),
                     icon-picker, emoji-data, cover-picker, cover-link (tautan cover),
                     cover-image, breadcrumbs, trash-dialog
    search/          palet pencarian Ctrl+K (search-dialog, chunk terpisah lewat search-host),
                     local-search (cocok judul di perangkat), recent-store (terakhir dibuka)
    files/           upload (XMLHttpRequest dengan kemajuan), upload-with-progress (toast),
                     file-url (alamat relatif berkas → alamat API)
    shortcuts/       daftar shortcut global, use-global-shortcuts, shortcuts-dialog
    access/          halaman "Kelola akses" (khusus owner): daftar email yang boleh masuk
    share/           link view: share-dialog (tombol Bagikan untuk owner), share-page (route
                     publik /s/$token), share-viewer (BlockNote baca-saja, chunk terpisah),
                     share-session (Yjs tanpa IndexedDB dan tanpa presence), access-time
    sidebar/         page-nav (daftar tervirtualisasi + drag-and-drop), page-row
    editor/          session (Y.Doc + IndexedDB + Hocuspocus), page-editor (BlockNote, chunk
                     terpisah), lazy-editor, editor-status (status simpan + avatar di topbar),
                     presence-store, dictionary (teks editor berbahasa Indonesia), palette,
                     constants, editor.css
    theme/           theme.ts (terang/gelap/sistem)
    home/            beranda: halaman baru dan yang terakhir diubah
  lib/api/           client.ts (client bersama), create-client.ts, errors.ts, schema.d.ts (hasil generate)
  lib/               env.ts, query.ts, utils.ts
  assets/brand/      tempat file logo Infinite Learning
  styles/globals.css token warna, font, utilitas brand
  test/setup.ts      setup Vitest
e2e/                 test Playwright; fixtures.ts (test + penjaga CSP), helpers.ts
scripts/             check-brand.ts, csp.ts (CSP hasil build)
```

Frontend dideploy ke Vercel lewat integrasi GitHub dan dashboard web; API dan collab tetap di VPS. `vercel.json` menyediakan fallback SPA, header keamanan, dan cache aset. Atur `VITE_API_URL` dan `VITE_COLLAB_URL` pada environment Vercel yang sesuai (Preview atau Production).

## Konvensi

- File `kebab-case`, komponen React `PascalCase`, impor memakai alias `@/`.
- Teks antarmuka berbahasa Indonesia dan dikumpulkan di `strings.ts` per fitur, tidak ditulis langsung di JSX.
- Ungu brand (`#8a3dff`) hanya aksen dan tidak pernah jadi warna teks. `bun run lint` menolaknya.
- Server state lewat TanStack Query, state antarmuka lewat Zustand. Aksi metadata dibuat optimistic dengan rollback.
- ID halaman dan file dibuat di client (UUID v7) supaya pembuatan bisa optimistic.
- Tidak ada URL yang di-hardcode; pakai `env` dari `@/lib/env`.
- File test di dalam `src/routes/` harus berawalan `-` (contoh `-routes.test.tsx`) supaya tidak dianggap route.
- Semua panggilan API lewat `api` dari `@/lib/api/client`; cookie sesi ikut terkirim karena `credentials: "include"`.

## Auth dan sesi

- Satu sumber kebenaran sesi: query `["me"]` (`features/auth/me.ts`), isinya user, workspace, dan role, atau `null` jika belum masuk.
- Guard ada di `routes/_app.tsx` (`beforeLoad`): tanpa sesi dialihkan ke `/login`, dengan `?redirect=` jika tujuannya bukan beranda. Komponen di bawah `_app` mengambil `me` dari `Route.useRouteContext()`.
- Login: `signInWithGoogle(redirectPath)` memindahkan browser ke Google, lalu kembali ke `redirectPath`. Kegagalan kembali ke `/login?error=<kode>`; kodenya diterjemahkan di `features/auth/strings.ts`.
- Tujuan setelah login selalu disaring `safeRedirectPath`, supaya `?redirect=` tidak bisa mengirim user ke situs lain.
- Respons 401 di tengah pemakaian ditangani sekali di `main.tsx` (`setUnauthorizedHandler`): sesi dilupakan dan user dibawa ke `/login`.
- **Daftar akun (Fase 4C):** akun yang dikeluarkan owner dijawab 403 `ACCOUNT_NOT_ALLOWED`. Klien API, unggahan, event SSE `access-revoked`, dan editor yang diputus server collab semuanya memanggil `notifyAccessRevoked()`; `main.tsx` lalu membuang cache dan salinan lokal dokumen dan membawa user ke `/login?error=access_revoked`. Setelah itu pengalihan 401 dibungkam supaya tidak menimpa alasannya. `/api/me` menangani 403 itu sendiri lewat guard `_app` (`consumeAccessRevoked`).
- Halaman masuk menerjemahkan `?error=account_not_registered` (ditolak Google karena belum didaftarkan) dan `access_revoked`.
- Halaman "Kelola akses" (`/pengaturan/akses`) dan menu-nya hanya untuk owner; email bisa ditempel banyak sekaligus (`splitEmails`), hapus memakai konfirmasi dan bersifat optimistic.

## Halaman (page tree)

- **Satu sumber data:** query `["pages"]` berisi seluruh metadata halaman aktif, flat. Sidebar, breadcrumb, beranda, dan halaman membacanya; tree disusun di client (`usePageTree`).
- **Semua aksi metadata ada di `features/pages/actions.ts` dan optimistic:** cache diubah dulu, permintaan menyusul. Jika gagal, hanya perubahan itu yang dibatalkan, lalu muncul toast. Komponen memanggilnya lewat `usePageActions()`; jangan memanggil API halaman langsung dari komponen.
- **Urutan permintaan per halaman dijaga** (`enqueue`): ubah nama tidak sampai ke server sebelum halaman selesai dibuat, dan anak menunggu induknya.
- **Jawaban lama tidak menimpa ketikan baru:** tiap halaman punya penghitung perubahan lokal. Jawaban server dipakai seutuhnya hanya jika tidak ada perubahan lokal yang lebih baru.
- **Perubahan dari anggota lain** datang lewat SSE (`usePageEvents`, dipasang di `AppShell`) dan diterapkan `applyPageEvent`: versi yang lebih lama dari cache diabaikan (banding `updatedAt`), dan event dari tab ini sendiri dilewati (header `X-Client-Id`).
- **Urutan sibling** memakai fractional index (`position.ts`) dan dibandingkan per kode karakter (`comparePages`), bukan `localeCompare`.
- **Sidebar tervirtualisasi dengan tinggi baris tetap** (`NAV_ROW_SIZE`). Drag-and-drop menghitung baris tujuan dari posisi pointer dan tinggi itu, jadi tinggi baris tidak boleh dibuat bervariasi. Aturan tempat jatuh ada di `drop.ts` (murni, punya unit test).
- Judul di halaman memakai state sendiri supaya kursor tidak melompat, dan disimpan 400 ms setelah ketikan terakhir.
- **Urutan favorit** (`favorite-order.ts`, `reorderFavorite`) diubah lewat seret di bagian Favorit atau Alt+↑/↓ pada barisnya. Tujuan dinyatakan sebagai "taruh sebelum favorit X", bukan indeks: sidebar hanya menampilkan favorit yang halamannya ada di tree. Baris favorit memakai ID draggable `favorite:<pageId>` dan tidak bisa dijatuhkan ke tree.

## Editor dan kolaborasi

- **Satu sesi per halaman** (`features/editor/session.ts`): `Y.Doc`, salinan lokal di IndexedDB (`y-indexeddb`), dan sambungan ke server collab. Dibuat saat editor dipasang dan dihancurkan saat dilepas; `PageView` di-key dengan `pageId`.
- **Isi tampil dari salinan lokal dulu.** Editor muncul begitu salinan lokal terbaca dan ada isinya, atau server sudah mengirim isinya, atau server tidak menjawab dalam 1,5 detik (supaya tetap bisa menulis saat offline). Tidak ada spinner.
- **Jangan pernah mengisi konten awal dari client.** Dua client yang sama-sama mengisi dokumen kosong akan menggandakan isinya saat digabung.
- **Token collab** diambil lewat fungsi `token` pada provider, jadi setiap sambungan (ulang) memakai token baru. Jeda sambung-ulang dibatasi 5 detik.
- **Status simpan:** sesi melaporkan status apa adanya (`offline` / `saving` / `saved`) ke `presence-store`; `EditorStatus` yang menghaluskan tampilannya supaya tidak berkedip. Atribut `data-sync-status` di DOM berisi status apa adanya dan dipakai e2e untuk menunggu "sudah tersimpan".
- **Presence:** tiap client mengisi field awareness `profile` (id, nama, foto, warna). Avatar di topbar dan cursor di dokumen memakai warna yang sama dari `palette.ts`, ditentukan dari ID user.
- **Chunk editor terpisah** (`lazy-editor.tsx`): BlockNote, Yjs, dan provider tidak masuk bundle awal. Loader route `/p/$pageId` memanggil `preloadEditor()`, yang dijalankan router saat link halaman di-hover. Jangan mengimpor `page-editor.tsx` atau `session.ts` secara statis dari luar folder `editor/` (impor `type` boleh).
- **Teks editor berbahasa Indonesia** lewat `dictionary.ts`; BlockNote tidak punya locale `id`. Jika versi BlockNote dinaikkan dan kamus `en` bertambah kunci, TypeScript akan menolak sampai kunci itu diterjemahkan.
- **Gaya editor** ada di `editor.css` (skala judul, tautan, warna seleksi, label cursor). `globals.css` wajib memuat `@source` ke `@blocknote/shadcn`, kalau tidak menu editor tampil tanpa gaya.
- **Keluar menghapus salinan lokal** semua dokumen dari perangkat (`clearLocalDocuments`).

## Pencarian, berkas, dan shortcut

- **Pencarian (Ctrl+K):** judul dicocokkan langsung dari cache `["pages"]` di setiap ketikan; server (`/api/search`, judul dan isi) dipanggil 150 ms setelah ketikan terakhir dan hanya menambah baris di bawah kecocokan lokal, supaya daftar tidak melompat. Kotak kosong menampilkan halaman yang terakhir dibuka di perangkat ini (`recent-store`). Chunk palet (termasuk cmdk) diunduh saat browser menganggur setelah shell tampil.
- **Ctrl+K di editor** membuat tautan jika ada teks terpilih (shortcut BlockNote); tanpa teks terpilih membuka pencarian. Aturannya di `use-global-shortcuts.ts`.
- **Shortcut global** didefinisikan di satu tempat (`features/shortcuts/shortcuts.ts`) dan dicocokkan lewat `event.code` atau `event.key`. Jangan memakai kombinasi milik browser (Ctrl+N, Ctrl+T, Ctrl+W, Ctrl+P, dst.); ada test yang menjaganya. Shortcut baru juga dicantumkan di `shortcuts-dialog.tsx`.
- **Berkas** diunggah sebagai body mentah ke `POST /api/files` (bukan multipart) lewat `uploadFile` di `features/files/upload.ts`, yang menolak berkas kosong atau melebihi `me.limits.maxUploadBytes` sebelum mengirim. Yang disimpan di dokumen dan di `coverUrl` adalah alamat relatif `/api/files/<id>`; `resolveFileUrl` memberinya host API saat ditampilkan. Jangan menyimpan alamat absolut.
- **Ikon halaman** dipilih dari `emojibase-data` (nama dan kata kunci berbahasa Inggris; emojibase tidak punya data Bahasa Indonesia). Emoji di atas `MAX_EMOJI_VERSION` (15) disaring karena tampil sebagai kotak kosong di Windows. Data emoji dimuat sebagai chunk terpisah saat pemilih pertama dibuka.
- **Cover** dari unggahan hanya menerima gambar raster; tipenya ditentukan server dari isi berkas. Cover juga bisa dari tautan (`cover-picker.tsx`): hanya `https:` (gambar http diblokir browser di halaman https), maksimal 2000 karakter seperti backend, dan gambarnya dimuat dulu sebelum dipasang. Semua gambar cover lewat `CoverImage`: tanpa Referer, dan tampil sebagai latar polos jika gagal dimuat.
- **Dialog tingkat aplikasi** (pencarian, pintasan) dibuka lewat `useOverlayStore` dan mengembalikan fokus ke elemen semula saat ditutup (`overlayReturnFocus`).

## Link view

- **Route publik `/s/$token`** (`routes/s.$token.tsx`) berada di luar layout `_app`: tanpa sesi, sidebar, dan topbar aplikasi. Respons 401 dari `/api/share/*` berarti "masukkan password", jadi tidak memicu pengalihan ke halaman masuk (`lib/api/client.ts`).
- **Keadaan link** dari query `["share-view", token]`: `open` (isi dan masa akses), `locked` (form password), atau `missing` (dicabut/dibuat ulang/halaman dihapus). Pemeriksaan ulang yang gagal karena jaringan tidak menutup halaman yang sedang dibaca.
- **Isi dibaca live dan baca-saja**: Y.Doc tanpa salinan IndexedDB dan tanpa awareness (`awareness: null`), BlockNote `editable={false}` tanpa menu. Saat server menutup dokumen (akses berakhir) provider memancarkan `close`, dan halaman memeriksa ulang keadaan link, sehingga beralih ke form password atau "Link tidak tersedia" tanpa dimuat ulang. Hal yang sama terjadi saat masa 7 hari habis (timer).
- **Sisa akses** ditulis per tanggal kalender perangkat (`access-time.ts`): "berakhir dalam N hari", lalu "berakhir hari ini".
- **Berkas di halaman yang dibagikan** dibuka lewat `resolveSharedFileUrl` (`/api/share/<token>/files/<id>`). Tautan ke halaman lain aplikasi tidak bisa dibuka dari link view; tautan ke situs lain dibuka di tab baru tanpa Referer.
- **Tombol "Bagikan"** di topbar hanya untuk owner (`me.role === "owner"`); halaman yang sedang dibagikan ditandai titik ungu dan teks "Dibagikan".
- `index.html` sudah memuat `<meta name="robots" content="noindex, nofollow">` untuk seluruh aplikasi; halaman link view menambahkan `referrer: no-referrer`.

## Keamanan: CSP dan header

- **CSP dipasang sebagai `<meta http-equiv>` saat build**, oleh plugin di `vite.config.ts` yang memanggil `scripts/csp.ts`. Host API dan collab diambil dari `VITE_API_URL` dan `VITE_COLLAB_URL`, karena domain tidak boleh ditulis langsung; build gagal jika keduanya kosong atau salah protokol. Dev server tidak memakai CSP (Vite butuh script inline untuk HMR).
- Script hanya dari aplikasi sendiri ditambah hash script tema di `index.html`, dihitung otomatis saat build. **Jangan menambah script inline atau `eval`**; jika script tema diubah, hash-nya ikut berubah sendiri. `style-src` mengizinkan `'unsafe-inline'` karena sonner dan BlockNote memasang gaya saat berjalan. Gambar boleh dari situs https mana pun (cover dari tautan).
- Header lain dikirim situs nginx frontend (`deploy/vps/nginx-notion-web.conf` di repo backend): HSTS, `nosniff`, `X-Frame-Options: DENY` (pengganti `frame-ancestors`, yang tidak berlaku lewat meta), `Referrer-Policy`, `Permissions-Policy`, `Cache-Control` (`/assets/*` selamanya, `index.html` selalu diperiksa ulang), dan fallback SPA ke `index.html`. Header ini tidak bisa diuji di lokal (`vite preview` tidak memakainya).

## Tema

`features/theme/theme.ts` menyimpan pilihan sebagai string polos di localStorage `infinite-notion:theme`. Skrip kecil di `index.html` membaca kunci yang sama sebelum React dimuat supaya tidak ada kedipan tema; jika kunci atau formatnya diubah, ubah keduanya.

## Test end-to-end

**Spec mengimpor `test` dan `expect` dari `./fixtures`, bukan dari `@playwright/test`.** Fixture otomatis di sana menggagalkan test jika browser melaporkan pelanggaran CSP, termasuk di konteks browser yang dibuat test sendiri. CSP hanya ada di build, jadi penjaga ini bermakna saat `E2E_PREVIEW=1`; jalankan suite di mode itu setelah menambah dependency atau memuat sumber dari luar.

`bun run e2e` menyalakan dua server sendiri di port khusus: backend mode test di 3101 (`bun run start:e2e` di `../backend`, di atas database test yang dikosongkan) dan Vite di 5174. Syaratnya: repo backend ada di `../backend` dan `TEST_DATABASE_URL` terisi di `../backend/.env`. Login di test memakai `loginAs()` dari `e2e/helpers.ts`, yang memanggil endpoint login khusus test di backend. E2E belum berjalan di CI.

- `e2e/pages.spec.ts` dan `e2e/editor.spec.ts` berbagi satu workspace dan mengosongkan halamannya di awal tiap test (`resetPages`). Test di tiap file berjalan bergantian, dan proyek `editor` menunggu proyek `halaman` selesai (lihat `playwright.config.ts`). Test baru yang membuat halaman ditaruh di salah satu dari dua file itu. Saat mengulang test (`--repeat-each`), tambahkan `--workers=1`; tanpa itu pengulangan berjalan paralel dan saling menghapus halaman.
- `e2e/polish.spec.ts` (Fase 4A: pencarian, berkas, ikon, cover, duplikat, shortcut, aksesibilitas, performa) juga berbagi workspace itu; proyek `polish` menunggu proyek `editor`.
- `e2e/access.spec.ts` (Fase 4C: daftar akun) berjalan setelah proyek `share`. `loginAs()` otomatis mendaftarkan email ke daftar akun; `loginAs(page, nama, email, { allowed: false })` untuk akun yang belum didaftarkan.
- `e2e/share.spec.ts` (Fase 4B: link view) juga berbagi workspace itu; proyek `share` menunggu proyek `polish`. Server e2e memakai `OWNER_EMAILS=pemilik-e2e@contoh.id` (`E2E_OWNER_EMAIL`), jadi hanya akun itu yang owner. Semua browser e2e datang dari alamat yang sama, jadi hitungan percobaan password dikosongkan di awal tiap test (`resetShareLimits`).
- **Mengukur performa harus di atas build produksi:** PowerShell `$env:E2E_PREVIEW = "1"; bun run e2e`. Batas waktu frame dan pindah halaman hanya ditegakkan di mode itu; di dev server angkanya hanya dicatat, karena React mode dev dan transformasi Vite membuatnya melompat-lompat tergantung beban mesin.
- Server e2e memakai cache Vite sendiri (`node_modules/.vite-e2e`, lewat `VITE_CACHE_DIR`) dan server backend e2e menyimpan berkas di folder temp dengan batas unggahan 1 MB.
- **Aksesibilitas** diperiksa otomatis dengan axe (WCAG 2.1 AA) di beranda, halaman dengan editor, palet pencarian, dialog pintasan, dan pemilih ikon, di tema terang dan gelap.

## Kontrak API

Backend mengekspor `openapi.json` (`bun run openapi:export` di repo backend). Setelah kontrak berubah, jalankan `bun run api:generate` di sini dan commit `schema.d.ts`. File itu di-commit supaya build produksi tidak bergantung pada checkout backend.

## Hal yang perlu diketahui

- **Logo** (`components/brand-logo.tsx`) memakai `src/assets/brand/logo.png` sebagai mask CSS berwarna `currentColor`: satu file untuk tema terang dan gelap. Ukurannya diatur lewat `h-*`. Cara membuat ulang `logo.png` ada di `src/assets/brand/README.md`.
- **`buttonVariants` melewatkan hasil `cva` ke `cn()`** (definisi `cva`-nya `buttonClasses`). Tanpa itu, `<Link>` bergaya tombol `outline` kehilangan bingkainya karena `border-transparent` bawaan ikut terpasang. Pertahankan jika `button.tsx` ditambahkan ulang lewat CLI.
- **Komponen `dialog`, `alert-dialog`, dan `sonner` di `components/ui/` ditulis tangan** mengikuti gaya `base-nova`, karena CLI shadcn meminta konfirmasi interaktif untuk menimpa `button.tsx`. Jika nanti ditambahkan ulang lewat CLI, bandingkan hasilnya dulu.
- **`TRASH_RETENTION_DAYS`** ada di `features/pages/strings.ts` dan di backend (`modules/pages/pages.ts`); ubah keduanya bersamaan.
- **`y-prosemirror` dan `y-protocols` adalah peer dependency opsional `@blocknote/core`** yang wajib ada untuk kolaborasi. Tanpa keduanya build tetap lolos, tetapi editor gagal saat dibuka ("Could not resolve y-prosemirror").
- **Jangan memasang paket `@blocknote/xl-*`** (GPL-3.0 atau komersial).
- **Menulis saat offline lalu langsung menutup tab** bisa kehilangan ketikan sepersekian detik terakhir: penulisan ke IndexedDB tidak seketika.
- **`better-auth` dikunci di versi yang sama dengan backend.** Naikkan keduanya bersamaan.
- **Biome dikunci di 2.6.5.** Windows (Smart App Control) di mesin dev memblokir `biome.exe` rilis yang masih terlalu baru. Naikkan versi hanya setelah `bunx biome --version` terbukti jalan.
- **`api:generate` berjalan lewat `bunx openapi-typescript@7.13.0`, di luar dependency project.** `openapi-typescript` belum mendukung TypeScript 7 yang dipakai project ini; lewat `bunx` ia memakai TypeScript 5 miliknya sendiri. Versi `openapi-typescript` dikunci di script; versi TypeScript 5-nya tidak (bunx hanya menerima satu paket).
- **Warna `--destructive` (tema terang) sedikit lebih gelap dari bawaan shadcn** (`oklch(0.53 0.22 27.325)`) supaya tombol "destructive" berkontras 4.5:1.
- **Warna `--muted-foreground` sedikit lebih gelap dari bawaan shadcn** (`oklch(0.54 0 0)`, bukan 0.556) supaya teks sekunder tetap berkontras 4.5:1 di atas latar hover dan item terpilih.
- **Pindah halaman didominasi pembuatan editor BlockNote** (kerja CPU sinkron, sekitar 30–100 ms tergantung beban mesin). Memarkir dokumen halaman yang ditinggalkan di memori sudah dicoba dan tidak mempercepat apa pun.
- **`node_modules` memakai tata letak terisolasi** (`linker = "isolated"` di `bunfig.toml`), seperti pnpm. Jangan diganti ke `hoisted`: `lib0` 0.2.x akan tersalin ke enam paket Yjs dan masuk bundle editor berkali-kali. Di Windows tata letak ini membuat path yang panjang (terpanjang sekitar 232 dari batas 260 karakter di lokasi sekarang); jika folder project dipindah ke path yang lebih panjang, `bun install` bisa gagal dengan `ENAMETOOLONG`.
- **Setelah `bun install` yang mengubah dependency, dev server yang sedang jalan harus di-restart.** Vite yang sudah jalan tetap menyajikan hasil optimasi dependency yang lama.
- **Akhir baris selalu LF** (`.gitattributes`), termasuk di Windows.
- Commit kecil dengan Conventional Commits. Jangan commit `.env`.
