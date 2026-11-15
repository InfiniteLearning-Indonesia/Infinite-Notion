# Infinite Notion — Frontend

SPA React untuk Infinite Notion, web app ala Notion untuk internal Infinite Learning. Backend ada di repo terpisah (`Infinite-Notion-API`), biasanya di folder sebelah: `../backend`.

Sebelum membuat atau mengubah UI, baca skill `infinite-notion-design` (`.claude/skills/infinite-notion-design/SKILL.md`).

## Perintah

| Perintah | Fungsi |
|---|---|
| `pnpm dev` | Dev server di http://localhost:5173 |
| `pnpm build` | Build produksi ke `dist/` |
| `pnpm lint` | Biome + penjaga aturan brand (`scripts/check-brand.ts`) |
| `pnpm format` | Format dan perbaiki otomatis dengan Biome |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Unit test (Vitest + Testing Library) |
| `pnpm e2e` | Test end-to-end (Playwright) dengan backend sungguhan |
| `pnpm api:generate` | Generate `src/lib/api/schema.d.ts` dari `../backend/openapi.json` |

Pekerjaan dianggap selesai jika `lint`, `typecheck`, dan `test` lolos. Untuk perubahan alur (login, navigasi, shell), jalankan juga `pnpm e2e`.

Setup pertama: `corepack enable pnpm`, `pnpm install`, salin `.env.example` menjadi `.env`. Untuk e2e: `pnpm exec playwright install chromium`.

## Stack

React 19, Vite, TypeScript strict, TanStack Router (file-based), TanStack Query, TanStack Virtual, Zustand, dnd-kit, Tailwind CSS v4, shadcn/ui gaya `base-nova` di atas Base UI, sonner (toast), Inter Variable, `openapi-fetch`, client Better Auth. Editor (mulai Fase 3): BlockNote + Yjs + Hocuspocus.

## Struktur

```
src/
  routes/            route file-based; `_app` = layout halaman yang butuh login
  routeTree.gen.ts   hasil generate plugin router; di-commit, jangan diedit
  components/ui/     komponen shadcn
  components/        komponen bersama lintas fitur (brand-logo, not-found, route-error)
  features/
    auth/            me.ts (sesi), auth-client.ts (login/logout), login-page, redirect
    shell/           app-shell, sidebar, topbar, user-menu, resize-handle, sidebar-store
    pages/           data dan aksi halaman: queries, cache, actions (optimistic), events (SSE),
                     tree, position, drop (proyeksi drag-and-drop), tree-store, page-view,
                     breadcrumbs, trash-dialog
    sidebar/         page-nav (daftar tervirtualisasi + drag-and-drop), page-row
    theme/           theme.ts (terang/gelap/sistem)
    home/            beranda: halaman baru dan yang terakhir diubah
  lib/api/           client.ts (client bersama), create-client.ts, errors.ts, schema.d.ts (hasil generate)
  lib/               env.ts, query.ts, utils.ts
  assets/brand/      tempat file logo Infinite Learning
  styles/globals.css token warna, font, utilitas brand
  test/setup.ts      setup Vitest
e2e/                 test Playwright
scripts/             check-brand.ts
```

## Konvensi

- File `kebab-case`, komponen React `PascalCase`, impor memakai alias `@/`.
- Teks antarmuka berbahasa Indonesia dan dikumpulkan di `strings.ts` per fitur, tidak ditulis langsung di JSX.
- Ungu brand (`#8a3dff`) hanya aksen dan tidak pernah jadi warna teks. `pnpm lint` menolaknya.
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

## Halaman (page tree)

- **Satu sumber data:** query `["pages"]` berisi seluruh metadata halaman aktif, flat. Sidebar, breadcrumb, beranda, dan halaman membacanya; tree disusun di client (`usePageTree`).
- **Semua aksi metadata ada di `features/pages/actions.ts` dan optimistic:** cache diubah dulu, permintaan menyusul. Jika gagal, hanya perubahan itu yang dibatalkan, lalu muncul toast. Komponen memanggilnya lewat `usePageActions()`; jangan memanggil API halaman langsung dari komponen.
- **Urutan permintaan per halaman dijaga** (`enqueue`): ubah nama tidak sampai ke server sebelum halaman selesai dibuat, dan anak menunggu induknya.
- **Jawaban lama tidak menimpa ketikan baru:** tiap halaman punya penghitung perubahan lokal. Jawaban server dipakai seutuhnya hanya jika tidak ada perubahan lokal yang lebih baru.
- **Perubahan dari anggota lain** datang lewat SSE (`usePageEvents`, dipasang di `AppShell`) dan diterapkan `applyPageEvent`: versi yang lebih lama dari cache diabaikan (banding `updatedAt`), dan event dari tab ini sendiri dilewati (header `X-Client-Id`).
- **Urutan sibling** memakai fractional index (`position.ts`) dan dibandingkan per kode karakter (`comparePages`), bukan `localeCompare`.
- **Sidebar tervirtualisasi dengan tinggi baris tetap** (`NAV_ROW_SIZE`). Drag-and-drop menghitung baris tujuan dari posisi pointer dan tinggi itu, jadi tinggi baris tidak boleh dibuat bervariasi. Aturan tempat jatuh ada di `drop.ts` (murni, punya unit test).
- Judul di halaman memakai state sendiri supaya kursor tidak melompat, dan disimpan 400 ms setelah ketikan terakhir.

## Tema

`features/theme/theme.ts` menyimpan pilihan sebagai string polos di localStorage `infinite-notion:theme`. Skrip kecil di `index.html` membaca kunci yang sama sebelum React dimuat supaya tidak ada kedipan tema; jika kunci atau formatnya diubah, ubah keduanya.

## Test end-to-end

`pnpm e2e` menyalakan dua server sendiri di port khusus: backend mode test di 3101 (`pnpm --dir ../backend start:e2e`, di atas database test yang dikosongkan) dan Vite di 5174. Syaratnya: repo backend ada di `../backend` dan `TEST_DATABASE_URL` terisi di `../backend/.env`. Login di test memakai `loginAs()` dari `e2e/helpers.ts`, yang memanggil endpoint login khusus test di backend. E2E belum berjalan di CI.

- `e2e/pages.spec.ts` berbagi satu workspace dan mengosongkan halamannya di awal tiap test (`resetPages`), jadi test di file itu berjalan bergantian. Test baru yang membuat halaman ditaruh di file itu, bukan di file yang berjalan paralel.
- **Mengukur performa harus di atas build produksi:** PowerShell `$env:E2E_PREVIEW = "1"; pnpm e2e`. Di dev server React jauh lebih lambat (sidebar 2.000 halaman: frame p95 sekitar 33 ms di dev, 16,7 ms di build produksi).

## Kontrak API

Backend mengekspor `openapi.json` (`pnpm openapi:export` di repo backend). Setelah kontrak berubah, jalankan `pnpm api:generate` di sini dan commit `schema.d.ts`. File itu di-commit supaya build Vercel tidak bergantung pada backend.

## Hal yang perlu diketahui

- **Logo masih wordmark teks.** `components/brand-logo.tsx` diganti setelah file logo ditaruh di `src/assets/brand/`.
- **Komponen `dialog`, `alert-dialog`, dan `sonner` di `components/ui/` ditulis tangan** mengikuti gaya `base-nova`, karena CLI shadcn meminta konfirmasi interaktif untuk menimpa `button.tsx`. Jika nanti ditambahkan ulang lewat CLI, bandingkan hasilnya dulu.
- **`TRASH_RETENTION_DAYS`** ada di `features/pages/strings.ts` dan di backend (`modules/pages/pages.ts`); ubah keduanya bersamaan.
- **`better-auth` dikunci di versi yang sama dengan backend.** Naikkan keduanya bersamaan.
- **Biome dikunci di 2.6.5.** Windows (Smart App Control) di mesin dev memblokir `biome.exe` rilis yang masih terlalu baru. Naikkan versi hanya setelah `pnpm exec biome --version` terbukti jalan.
- **`api:generate` berjalan lewat `pnpm dlx` dengan TypeScript 5.9.3.** `openapi-typescript` belum mendukung TypeScript 7 yang dipakai project ini. Versi keduanya dikunci di script.
- **Akhir baris selalu LF** (`.gitattributes`), termasuk di Windows.
- Commit kecil dengan Conventional Commits. Jangan commit `.env`.
