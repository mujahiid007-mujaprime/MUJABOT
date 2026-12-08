# Aktivasi MUJABOT AI

Dokumen ini menjelaskan pengaturan server-side untuk mesin gambar dan video MUJABOT. Nama provider dan alamat upstream disimpan di Environment Variables Vercel, bukan di antarmuka publik.

## Environment Variables

Tambahkan dua variable berikut pada Vercel → Project → Settings → Environment Variables:

- `MUJABOT_ENGINE_KEY`: API key layanan yang digunakan pemilik proyek.
- `MUJABOT_ENGINE_BASE_URL`: base URL HTTPS layanan API.

Pilih Production, Preview, dan Development sesuai kebutuhan. Setelah menyimpan variable, lakukan redeploy.

## Fitur gambar

- Endpoint internal: `POST /api/engine/image`
- Model utama: Nano Banana Pro 2.1.
- Mendukung prompt teks dan gambar referensi.
- Proses sinkron; UI menampilkan hasil atau alasan kegagalan.
- Endpoint unduh gambar: `GET /api/engine/image-download`.

## Fitur video

- Endpoint internal submit: `POST /api/engine/video`.
- Endpoint status: `GET /api/engine/video-status?id=...`.
- Endpoint unduh: `GET /api/engine/video-download?id=...`.
- Job ID dipantau oleh MUJABOT sampai status selesai atau gagal.
- Hasil video diunduh sebagai MP4.

## Status dan keamanan

- `GET /api/engine/status` memeriksa keberadaan konfigurasi, koneksi, dan saldo.
- Secret hanya digunakan pada Vercel Function.
- Browser hanya mengakses endpoint internal MUJABOT.
- Jangan menampilkan API key atau base URL upstream pada antarmuka.
- Untuk white-label yang lebih kuat, gunakan repository GitHub private dan jangan membagikan riwayat commit yang memuat konfigurasi provider.

## Batasan watermark

Alat watermark lokal menyamarkan area pilihan menggunakan blur pada browser. Fitur ini tidak melakukan AI inpainting dan tidak menghapus watermark secara sempurna. Output MP4 tersedia jika encoder browser mendukungnya; jika tidak, hasil diekspor sebagai WebM.
