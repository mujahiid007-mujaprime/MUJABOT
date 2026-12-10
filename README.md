# MUJABOT — Mujahiid | MujaBot

MUJABOT adalah aplikasi SPA React + Vite bertema **Dark Liquid Glass** untuk membuat gambar, video, suara, deskripsi visual, dan konten AI.

## Urutan menu

1. **Generate Video** — text-to-video dan image-to-video, pemantauan Job ID, preview, dan unduhan MP4.
2. **Generate Gambar** — pilih NexaBot Nano Banana Pro 2.1 atau Replicate FLUX; mendukung text-to-image dan image-to-image.
3. **Generate Gambar dan Deskripsi** — Gemini menyusun variasi prompt dari foto referensi; gambar dirender dengan provider terpilih (NexaBot atau Replicate).
4. **Generate Gambar to Deskripsi** — menganalisis foto, menyusun prompt visual, lalu dapat langsung membuat gambar baru memakai Nano Banana atau Replicate.
5. **Generate Suara** — text-to-speech melalui Gemini atau ElevenLabs.
6. **Generate AI Lainnya** — caption, artikel, deskripsi produk, naskah video, ide konten, dan prompt AI.

## Sistem Generate Gambar v1.6.1

MUJABOT menyediakan dua provider yang dapat dipilih secara manual:

- **NexaBot Nano Banana Pro 2.1** untuk text-to-image dan image-to-image. API dipanggil dari backend Vercel menggunakan `NEXA_API_KEY`; browser tidak menerima secret.
- **Replicate FLUX Schnell** untuk text-to-image dan **FLUX Kontext Dev** untuk image-to-image. Job dibuat sekali, lalu status job yang sama diperiksa sampai hasil tersedia.
- Provider yang dipilih digunakan bersama pada Generate Gambar, Studio Pose, dan Generate Gambar to Deskripsi.
- Tidak ada fallback otomatis antar-provider. Timeout tidak dikirim ulang otomatis agar tidak berisiko membuat tagihan ganda. Hanya respons HTTP 503 dari NexaBot yang dicoba ulang maksimal dua kali sesuai panduan provider.
- Gambar referensi dikompresi di browser sebelum dikirim ke backend.
- Mendukung rasio Auto, 1:1, 4:5, 2:3, 9:16, 5:4, 3:2, dan 16:9.
- Studio variasi gambar dibatasi maksimal 4 gambar per batch dan berjalan satu per satu.

**Catatan timeout:** endpoint gambar Nano Banana yang didokumentasikan NexaBot bersifat sinkron dan dapat memerlukan sekitar 30–60 detik. Fungsi Vercel pada konfigurasi proyek ini dibatasi 60 detik agar kompatibel dengan konfigurasi Hobby yang sudah digunakan. Jika provider memerlukan waktu lebih lama, Vercel tetap dapat menghentikan request; durasi yang lebih panjang memerlukan paket Vercel yang mendukung batas fungsi lebih tinggi. Tidak ada provider eksternal yang dapat menjamin keberhasilan 100% atau waktu selesai yang selalu sama.

## Menjalankan di komputer

1. Gunakan Node.js 22 atau 24.
2. Ekstrak ZIP proyek.
3. Buka folder proyek di Terminal / Command Prompt.
4. Jalankan:

   ```bash
   npm install
   npm run dev
   ```

5. Buka alamat lokal Vite (biasanya `http://localhost:5173`).
6. Masukkan Gemini dan ElevenLabs API Key melalui API Settings.
7. Untuk endpoint server-side secara lokal, gunakan `vercel dev` dan atur Environment Variables di `.env.local`.

## Deploy ke Vercel

- Framework: Vite
- Build command: `npm run build`
- Output directory: `dist`
- Root directory: folder proyek yang berisi `package.json`

### Environment Variables

Untuk Generate Gambar dengan Nano Banana:

- `NEXA_API_KEY`

Untuk Generate Gambar dengan Replicate:

- `REPLICATE_API_TOKEN`

Untuk Generate Video:

- `MUJABOT_ENGINE_KEY`
- `MUJABOT_ENGINE_BASE_URL`

Gemini dan ElevenLabs dapat dimasukkan melalui API Settings. Secret NexaBot, Replicate, dan MUJABOT Video Engine harus disimpan di Vercel Environment Variables, bukan di frontend atau repository.

Set Environment Variables pada Production (dan Preview/Development jika diperlukan), kemudian lakukan redeploy.

## Format unduhan

- Gambar dan variasi gambar: PNG.
- Galeri variasi: ZIP berisi file PNG.
- Video generator: MP4.
- Hasil alat watermark lokal: MP4 jika encoder browser tersedia, selain itu WebM.
- TTS Gemini: WAV.
- TTS ElevenLabs: MP3.

## Mode embed

Tambahkan `?embed=1` pada URL. Contoh:

```html
<iframe src="https://domain-mujabot-anda.vercel.app/?embed=1" title="MUJABOT" width="100%" height="900" style="border:0;border-radius:24px;overflow:hidden"></iframe>
```

Gunakan `?embed=1&tab=generate` untuk membuka tab Generate Gambar. Tab yang didukung: `video`, `generate`, `pose`, `description`, `tts`, dan `ai-tools`.

## Keamanan dan biaya

- Jangan menaruh secret API di frontend, localStorage, repository, atau screenshot.
- Token NexaBot dan Replicate hanya dibaca di backend Vercel.
- Gemini dan ElevenLabs masih memakai key client-side sesuai versi awal. Untuk situs publik multi-pengguna, pindahkan integrasi tersebut ke backend dan batasi akses aplikasi.
- Generate gambar dan video dapat mengurangi saldo API.
- Jika proses mengalami timeout, periksa riwayat prediction dan saldo sebelum mengirim permintaan baru.
- Status KEY CONFIGURED hanya berarti secret ditemukan; status tersebut tidak menjamin saldo, billing, izin model, atau ketersediaan provider.
