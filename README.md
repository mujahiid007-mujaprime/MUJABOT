# MUJABOT — Mujahiid | MujaBot

Aplikasi SPA React + Vite dengan tema Dark Liquid Glass untuk deskripsi gambar, generasi gambar multi-provider, Studio Pose, text-to-speech, dan generasi video.

## Fitur

- App Deskripsi: ekstraksi prompt visual menggunakan Gemini.
- App Generate Gambar: fal.ai, Replicate, Hugging Face, NexRouter, Google Gemini, dan MUJABOT AI.
- App Studio Pose: perencanaan pose terstruktur, variasi sudut kamera, regenerasi per kartu, lightbox, ekspor ZIP, dan fallback provider otomatis.
- App Generate Video: text-to-video dan image-to-video, pemantauan Job ID, preview, unduhan MP4.
- Alat Watermark Lokal: crop untuk membuang bagian frame di luar area yang dipertahankan, atau blur untuk menyamarkan area tertentu. Audio disertakan jika browser mendukung. Ini bukan AI inpainting.
- App TTS: Gemini menghasilkan WAV dan ElevenLabs menghasilkan MP3.
- Input gambar universal: file picker, drag & drop, dan paste clipboard.
- Fallback gambar berurutan setelah penolakan provider yang jelas; timeout tidak memicu fallback agar tidak membuat request berbayar ganda.
- Logo MUJABOT transparan tanpa kotak latar pada navbar, sidebar, dan mode embed.
- Pilihan rasio gambar: Auto, 1:1, 4:5, 2:3, 9:16, 5:4, 3:2, dan 16:9; rasio diterapkan sesuai dukungan provider.
- API Settings, status API, toast, localStorage, retry/backoff, dan mode embed `?embed=1`.

## Menjalankan di komputer

1. Install Node.js 24.x agar sama dengan runtime Vercel proyek.
2. Ekstrak ZIP proyek ini.
3. Buka folder proyek di Terminal / Command Prompt.
4. Jalankan:

   ```bash
   npm install
   npm run dev
   ```

5. Buka alamat lokal Vite (biasanya `http://localhost:5173`).
6. Masukkan Gemini dan ElevenLabs API Key melalui API Settings.
7. Untuk API provider server-side secara lokal, gunakan `vercel dev` setelah `vercel link` dan atur Environment Variables di `.env.local`.

## Deploy ke Vercel

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: folder proyek yang berisi `package.json`

Tambahkan secret sesuai provider yang ingin digunakan:

- `FAL_KEY`
- `REPLICATE_API_TOKEN`
- `HUGGINGFACE_API_TOKEN`
- `NEXROUTER_API_KEY`
- `MUJABOT_ENGINE_KEY`
- `MUJABOT_ENGINE_BASE_URL`

Untuk MUJABOT AI, pindahkan API key yang sebelumnya dipakai ke `MUJABOT_ENGINE_KEY`. Isi `MUJABOT_ENGINE_BASE_URL` dengan base URL layanan yang diberikan kepada pemilik proyek. Set kedua variable pada Production, Preview, dan Development sesuai kebutuhan, lalu redeploy. Setelah deployment baru berhasil diverifikasi, secret lama yang sudah tidak digunakan dapat dihapus.

## NexRouter

1. Tambahkan `NEXROUTER_API_KEY` di Vercel.
2. Redeploy project.
3. Pilih NexRouter di App Generate Gambar atau Studio Pose dan masukkan ID model gambar dari katalog akun.
4. Tidak semua model mendukung text-to-image dan image-to-image; periksa kompatibilitas model sebelum digunakan.

## Format unduhan

- Gambar dan setiap gambar pose: PNG.
- Galeri Studio Pose: ZIP berisi file PNG.
- Video generator: MP4.
- Hasil alat watermark lokal: MP4 jika encoder browser tersedia, selain itu WebM.
- TTS Gemini: WAV.
- TTS ElevenLabs: MP3.

## Mode embed

Tambahkan `?embed=1` pada URL. Contoh:

```html
<iframe src="https://domain-mujabot-anda.vercel.app/?embed=1" title="MUJABOT" width="100%" height="900" style="border:0;border-radius:24px;overflow:hidden"></iframe>
```

Gunakan `?embed=1&tab=generate` untuk membuka tab Generate Gambar saat embed. Tab yang didukung: `description`, `generate`, `pose`, `tts`, dan `video`.

## Keamanan

- Simpan API key provider gambar dan video hanya di Environment Variables Vercel.
- Jangan menaruh secret di frontend, localStorage, repository, atau screenshot.
- Untuk white-label, gunakan repository GitHub private. Label antarmuka dan endpoint internal sudah memakai nama MUJABOT, tetapi repository publik atau riwayat commit lama dapat mengungkap konfigurasi server.
- Gemini dan ElevenLabs mengikuti koneksi client-side pada versi ini. Untuk situs publik multi-pengguna, pindahkan kedua integrasi tersebut ke backend.
- Generate gambar dan video dapat mengurangi saldo API. Batasi akses situs bila digunakan oleh banyak orang.

## Catatan kompatibilitas

Status CONFIGURED hanya menunjukkan secret ditemukan di server; saldo, billing, izin model, dan ketersediaan layanan tetap mengikuti akun masing-masing provider. Fallback dapat mengirim permintaan ke provider alternatif yang telah dikonfigurasi dan dapat dikenakan biaya sesuai akun. Permintaan yang ditolak safety filter tidak dapat dipaksa; coba foto atau prompt lain, atau pilih provider image-to-image alternatif.
