# MUJABOT v1.6.1 — NexaBot Nano Banana Pro 2.1

## Perubahan
- Menambahkan backend server-side `POST /api/nexabot/image` menggunakan `NEXA_API_KEY`.
- Menggunakan model `nano_banana_pro_2_1` dan endpoint NexaBot yang tercantum dalam panduan proyek.
- Menambahkan pilihan provider NexaBot / Replicate di Generate Gambar dan Studio Pose.
- Menambahkan opsi generate gambar langsung dari halaman Generate Gambar to Deskripsi dengan model pilihan, termasuk Nano Banana.
- Menambahkan status secret NexaBot pada sidebar, API Settings, dan endpoint provider status.
- Menambahkan proxy unduh hasil gambar NexaBot agar browser tidak bergantung pada CORS provider.
- Tidak melakukan fallback provider otomatis dan tidak mengulang request yang timeout. Hanya HTTP 503 yang boleh dicoba ulang, maksimal dua kali, sesuai panduan NexaBot.

## Environment Variables Vercel
Pastikan `NEXA_API_KEY` terpasang untuk Production, lalu redeploy.

## Batas timeout Vercel
Endpoint gambar NexaBot bersifat sinkron. Konfigurasi proyek ini mempertahankan batas fungsi 60 detik agar kompatibel dengan konfigurasi Vercel Hobby yang digunakan oleh engine gambar sebelumnya. Frontend menunggu sampai 65 detik dan backend membatasi panggilan upstream pada 58 detik. Jika NexaBot memproses lebih lama daripada batas tersebut, Vercel tetap dapat menghentikan fungsi; peningkatan batas di atas 60 detik memerlukan paket Vercel yang mendukung durasi fungsi lebih panjang. Hal ini tidak dapat dijamin 100% oleh kode aplikasi karena proses gambar berlangsung di sisi provider.
