# MUJABOT v1.6.2 — Perbaikan timeout Nano Banana Pro 2.1

## Diagnosis dari Production
- Log Vercel 10 Desember 2026 mencatat dua kegagalan pada `POST /api/nexabot/image`.
- Kedua request berhenti pada sekitar 58 detik dengan `TimeoutError`.
- API Key terdeteksi; error terjadi saat fungsi server menunggu respons upstream NexaBot.

## Perubahan
- Batas fungsi Vercel `/api/nexabot/image` dinaikkan dari 60 menjadi 300 detik.
- Batas tunggu upstream NexaBot dinaikkan dari 58 menjadi 270 detik.
- Browser menunggu hingga 280 detik agar sempat menerima pesan kegagalan yang jelas dari server.
- Menambahkan log diagnostik aman (panjang prompt, rasio, ada/tidaknya referensi, ukuran referensi); tidak mencatat API key, prompt, atau isi gambar.
- Tetap tidak mengulang request yang timeout agar tidak terjadi tagihan ganda.
- Generate Gambar dan Deskripsi tetap memproses variasi satu per satu.

## Persyaratan Vercel
- Paket Hobby mendukung maksimal 300 detik untuk Vercel Functions dengan Fluid Compute.
- Pastikan Fluid Compute aktif di Project Settings → Functions.
- Deploy ulang setelah perubahan konfigurasi.

## Batasan
Perubahan ini menghilangkan batas 58 detik yang terbukti terlalu pendek. Ini tidak dapat memaksa NexaBot mengembalikan gambar jika layanan upstream berhenti atau membutuhkan lebih dari 270 detik. Tes generate sungguhan tetap perlu dilakukan dengan persetujuan pemilik akun karena dapat memakai kredit NexaBot.
