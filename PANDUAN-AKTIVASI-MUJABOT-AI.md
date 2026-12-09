# Panduan Aktivasi MUJABOT Video Engine

Pada MUJABOT v1.6.0, engine MUJABOT tidak lagi digunakan untuk Generate Gambar. Generator gambar memakai Replicate. Dua variable berikut hanya dipakai untuk menu Generate Video.

## Environment Variables Vercel

Tambahkan:
- `MUJABOT_ENGINE_BASE_URL`: alamat dasar layanan engine dengan HTTPS.
- `MUJABOT_ENGINE_KEY`: API key server-side untuk mengakses layanan engine.

Pilih environment Production, Preview, dan Development sesuai kebutuhan. Jangan menaruh secret di frontend, `localStorage`, GitHub, atau screenshot publik. Setelah mengubah environment variable, lakukan redeploy.

## Generate Video

Menu Generate Video mengirim permintaan melalui endpoint backend engine:
- Submit: `POST /api/v1/api`
- Status job: `GET /api/v1/jobs/:id`
- Download: `GET /api/v1/jobs/:id/download`

MUJABOT memantau `job_id` sampai status selesai atau gagal. File hasil harus segera diunduh dan disimpan karena layanan dapat menerapkan masa simpan terbatas.

## Status dan keamanan

- `GET /api/engine/status` memeriksa autentikasi dan saldo untuk layanan video.
- Secret hanya dibaca oleh backend Vercel.
- Endpoint internal memeriksa same-origin dan menerapkan rate limit.
- Status konfigurasi tidak menjamin saldo, izin model, atau ketersediaan layanan.
- Generator gambar MUJABOT menggunakan Replicate dan tidak memakai endpoint image engine ini.
