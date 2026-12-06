# MUJABOT — Mujahiid | MujaBot

Aplikasi SPA React + Vite untuk deskripsi gambar, generasi gambar, multi-angle pose, dan text-to-speech dengan tema Dark Liquid Glass.

## Fitur

- App Deskripsi: ekstraksi prompt visual dari gambar menggunakan Gemini 2.5 Flash.
- App Generate Gambar: image-to-image / text-to-image dengan Gemini 2.5 Flash Image atau Gemini 3.1 Flash Image.
- App Studio Pose: perencanaan prompt JSON lalu pembuatan beberapa pose paralel, regenerasi per kartu, lightbox, dan ekspor ZIP.
- App TTS: Gemini Flash Preview TTS ke WAV dan ElevenLabs ke MP3, plus voice manager.
- Input gambar universal: file picker, drag & drop, dan paste dari clipboard.
- API Settings, status API, toast, localStorage, retry/backoff, serta mode embed `?embed=1`.

## Menjalankan di komputer

1. Install Node.js versi 20 atau lebih baru.
2. Ekstrak ZIP proyek ini.
3. Buka folder `mujabot` di Terminal / Command Prompt.
4. Jalankan:

   ```bash
   npm install
   npm run dev
   ```

5. Buka alamat lokal yang ditampilkan Vite (biasanya `http://localhost:5173`).
6. Klik **API Settings**, masukkan API Key milik sendiri, lalu simpan.

## Deploy ke Vercel

1. Buat repository baru di GitHub, misalnya `MUJABOT`.
2. Upload seluruh isi folder proyek ini ke repository tersebut (bukan folder ZIP-nya).
3. Di Vercel pilih **Add New → Project**, lalu impor repository GitHub.
4. Framework akan terdeteksi sebagai **Vite**. Build command: `npm run build`; output directory: `dist`.
5. Klik **Deploy**. Setiap push ke branch production akan memicu deployment berikutnya.

Tidak perlu mengisi API Key di Environment Variables Vercel karena aplikasi ini memakai API Key yang dimasukkan sendiri oleh setiap pengguna di browser.

## Mode embed

Tambahkan `?embed=1` pada URL untuk tampilan embed yang lebih ringkas. Contoh:

```html
<iframe src="https://domain-mujabot-anda.vercel.app/?embed=1" title="MUJABOT" width="100%" height="900" style="border:0;border-radius:24px;overflow:hidden"></iframe>
```

Gunakan `?embed=1&tab=generate` untuk membuka tab Generate Gambar saat embed. Nilai tab yang didukung: `description`, `generate`, `pose`, `tts`.

## Catatan keamanan API Key

Aplikasi mengikuti mode koneksi langsung dari browser: API Key disimpan pada `localStorage` browser dengan key `gemini_api_key` dan `elevenlabs_api_key`, kemudian dipakai oleh browser untuk menghubungi provider. Ini praktis untuk aplikasi pribadi, tetapi **bukan penyimpanan rahasia yang aman untuk situs publik**. API Key dapat terlihat oleh pemilik browser melalui DevTools / request jaringan dan dapat diakses skrip yang berjalan pada origin yang sama. Jangan gunakan API Key dengan izin luas atau saldo besar. Untuk layanan publik multi-pengguna, pindahkan panggilan provider ke backend/serverless proxy dan simpan secret hanya di environment server.

ElevenLabs sendiri menyarankan agar API Key tidak diekspos pada kode sisi klien. Karena mode direct-client diminta untuk versi ini, gunakan key dengan scope dan kuota terbatas.

## Model dan kompatibilitas

- Deskripsi & AI Auto-Write: `gemini-2.5-flash`.
- Generate Gambar: `gemini-2.5-flash-image` (legacy) dan `gemini-3.1-flash-image` (default).
- Studio Pose: planning `gemini-2.5-flash`, image generation `gemini-2.5-flash-image`.
- Gemini TTS: `gemini-2.5-flash-preview-tts`.
- ElevenLabs: `eleven_multilingual_v2` ke output `mp3_44100_128`.

Ketersediaan model, akses API, kuota, CORS, dan biaya mengikuti akun serta kebijakan provider dan dapat berubah. Gemini 2.5 Flash Image sudah berstatus legacy/deprecated; gunakan Gemini 3.1 Flash Image untuk pekerjaan baru.
