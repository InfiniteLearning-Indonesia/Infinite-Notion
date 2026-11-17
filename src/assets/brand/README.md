# Logo Infinite Learning

- `logo-white-og.png` — file asli dari tim (putih di atas latar transparan, 1400×450). Tidak
  dimuat aplikasi; disimpan sebagai sumber.
- `logo.png` — versi yang dipakai aplikasi: ruang kosong di tepi dipotong, lalu diperkecil ke
  lebar 480px (27 KB).

`src/components/brand-logo.tsx` memakai `logo.png` sebagai mask CSS yang diwarnai dengan warna
teks di sekitarnya, jadi satu file cukup untuk tema terang dan gelap. Warna putih di file tidak
berpengaruh; yang dipakai hanya transparansinya.

Jika logo diganti: buat ulang `logo.png` dari file aslinya (potong tepi transparan, lebar 480px)
dan sesuaikan `LOGO_ASPECT` di `brand-logo.tsx` dengan ukuran barunya. File SVG satu warna juga
bisa dipakai dengan cara yang sama.
