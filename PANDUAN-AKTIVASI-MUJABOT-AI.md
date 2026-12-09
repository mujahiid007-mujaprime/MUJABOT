# Panduan Aktivasi MUJABOT AI

Dokumen ini menjelaskan konfigurasi backend gambar dan video MUJABOT tanpa menampilkan identitas penyedia layanan eksternal pada antarmuka publik.

## 1. Environment Variables Vercel

Tambahkan dua secret pada Project Settings → Environment Variables:

- `MUJABOT_ENGINE_BASE_URL`: alamat dasar layanan engine, wajib menggunakan HTTPS.
- `MUJABOT_ENGINE_KEY`: API key server-side untuk mengakses layanan engine.

Pilih environment Production, Preview, dan Development sesuai kebutuhan. Jangan menaruh secret di frontend, `localStorage`, GitHub, atau screenshot publik. Setelah mengubah environment variable, lakukan redeploy.

## 2. Generate gambar

MUJABOT menggunakan endpoint backend engine untuk menghasilkan gambar dan mengedit foto referensi.

- Method: `POST /api/v1/image`
- Header: `x-api-key` dan `Content-Type: application/json`.
- Body: `prompt`, `aspect`, dan `images` opsional.
- Rasio yang didukung: `auto`, `1:1`, `16:9`, `9:16`, `4:5`, `5:4`, `3:2`, dan `2:3`.
- Proses gambar bersifat sinkron; backend MUJABOT membatasi waktu tunggu dan tidak mengirim secret ke browser.

## 3. Generate video

Menu App Generate Video mengirim permintaan melalui endpoint backend engine.

- Submit: `POST /api/v1/api`
- Status job: `GET /api/v1/jobs/:id`
- Download: `GET /api/v1/jobs/:id/download`

MUJABOT memantau `job_id` sampai status selesai atau gagal. File hasil harus segera diunduh dan disimpan karena layanan dapat menerapkan masa simpan terbatas.

## 4. Status dan keamanan

Endpoint status internal MUJABOT memeriksa apakah secret tersedia dan apakah engine dapat dijangkau. Status konfigurasi tidak menjamin saldo, izin model, atau ketersediaan layanan.

- Secret hanya dibaca oleh backend Vercel.
- Endpoint internal memeriksa same-origin dan menerapkan rate limit.
- URL media hasil divalidasi sebelum diproxy.
- Status job dan kredit tidak disimpan ke Supabase.
- Tidak ada perubahan skema, tabel, policy, atau konfigurasi Supabase BLK Meulaboh.

## 5. Batasan

- Penghapusan watermark berbasis AI/inpainting memerlukan endpoint resmi yang secara eksplisit mendukung proses tersebut.
- Fitur crop video dapat membuang area tepi yang memuat watermark; fitur ini tidak merekonstruksi latar yang terpotong.
- Gunakan hasil video hanya sesuai hak penggunaan dan ketentuan layanan sumbernya.
