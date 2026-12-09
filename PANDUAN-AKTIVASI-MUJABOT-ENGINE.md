# Aktivasi MUJABOT Video Engine

Pada MUJABOT v1.6.0, `MUJABOT_ENGINE_KEY` dan `MUJABOT_ENGINE_BASE_URL` digunakan khusus untuk Generate Video. Generate Gambar telah dipindahkan ke sistem antrean asinkron Replicate.

## Environment Variables

Tambahkan pada Vercel → Project → Settings → Environment Variables:

- `MUJABOT_ENGINE_KEY`: API key layanan video.
- `MUJABOT_ENGINE_BASE_URL`: base URL HTTPS layanan API.

Pilih Production, Preview, dan Development sesuai kebutuhan. Setelah menyimpan variable, lakukan redeploy.

## Fitur video

- Endpoint internal submit: `POST /api/engine/video`.
- Endpoint status: `GET /api/engine/video-status?id=...`.
- Endpoint unduh: `GET /api/engine/video-download?id=...`.
- Job ID dipantau oleh MUJABOT sampai status selesai atau gagal.
- Hasil video diunduh sebagai MP4.

## Status dan keamanan

- `GET /api/engine/status` memeriksa konfigurasi, koneksi, dan saldo layanan video.
- Secret hanya digunakan pada Vercel Function.
- Browser hanya mengakses endpoint internal MUJABOT.
- Jangan menampilkan API key atau base URL upstream pada antarmuka.
