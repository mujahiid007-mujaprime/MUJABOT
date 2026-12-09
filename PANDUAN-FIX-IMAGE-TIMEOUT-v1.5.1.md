# Panduan MUJABOT v1.5.1

## Apa yang ditemukan

Log Production Vercel untuk deployment v1.5.0 menunjukkan `TimeoutError` pada route `/api/engine/image` setelah `90009 ms`. Artinya, kode MUJABOT sendiri membatalkan koneksi pada batas 90 detik sebelum API upstream memberikan respons final.

Pemeriksaan `/api/engine/status` setelah kejadian menunjukkan API terkonfigurasi dan dapat dijangkau, saldo 3.8 kredit, biaya gambar 0.5 kredit, dan endpoint model melaporkan tersedia. Pemeriksaan GET tersebut bukan tes generasi gambar langsung.

## Perubahan v1.5.1

- Batas route `api/engine/image.js`: 300 detik.
- Timeout permintaan upstream: 270 detik.
- Log diagnostik hanya mencatat ukuran foto, rasio, panjang prompt, dan durasi; tidak mencatat isi prompt, foto, atau API key.
- Tombol coba ulang otomatis disembunyikan pada timeout ambigu agar pengguna tidak membuat generasi berbayar ganda.

## Cara memasang

1. Ekstrak ZIP ini.
2. Unggah isi folder `MUJABOT-main` ke repository GitHub yang terhubung ke project Vercel (branch `main`), atau gunakan metode deployment source yang biasa dipakai.
3. Pastikan project Vercel memakai Fluid Compute. Pengaturan project sudah diminta aktif melalui koneksi Vercel; periksa Settings → Functions jika dashboard belum menampilkannya.
4. Deploy Production dan tunggu status `READY`.
5. Buka Studio Pose dan uji satu pose dengan satu foto referensi.

## Penting

Jangan menekan generate berulang kali setelah timeout. Periksa riwayat dan saldo API terlebih dahulu. Jika masih timeout setelah 270 detik, masalahnya kemungkinan berada di proses generasi upstream atau kapasitas layanan API. Kirimkan log terbaru dari `/api/engine/image`; jangan kirim API key.
