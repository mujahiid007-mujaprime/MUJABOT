# Panduan Update Vercel MUJABOT v1.4.5

1. Ekstrak source v1.4.5.
2. Upload isi folder proyek ke repository GitHub branch production.
3. Pastikan Vercel menggunakan framework Vite, `npm run build`, output `dist`.
4. Pastikan Environment Variables berikut sudah tersedia: `MUJABOT_ENGINE_KEY` dan `MUJABOT_ENGINE_BASE_URL`, beserta secret provider lain yang digunakan.
5. Tunggu deployment berstatus Ready.
6. Buka situs dan lakukan hard refresh.

## Perubahan

- Logo MUJABOT baru menggantikan ikon speaker pada header brand.
- Label provider backend diganti menjadi MUJABOT AI dan endpoint internal menggunakan `/api/engine`.
- Studio Pose memakai prompt netral yang dibersihkan dari istilah ambigu seperti "intimate".
- Jika model utama menolak prompt atau foto melalui safety filter, UI memberi opsi manual untuk mencoba FLUX.3 Klein jika key fal.ai tersedia.
- Alat watermark lokal menandai area video dan menyamarkannya dengan blur di browser.
- Unduhan gambar dan pose distandardisasi ke PNG; galeri pose tetap ZIP; video utama MP4; TTS WAV/MP3.

## Catatan

Alat watermark lokal menggunakan blur area, bukan AI inpainting. Output MP4 bergantung pada dukungan encoder browser; WebM menjadi fallback. Safety filter provider tidak dinonaktifkan.
