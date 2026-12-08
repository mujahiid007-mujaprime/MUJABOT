# MUJABOT v1.4.7 — Perbaikan Generate Gambar dan Logo

## Perubahan
- Generate Gambar dan Studio Pose mencoba provider alternatif yang sudah dikonfigurasi setelah penolakan yang jelas dari provider utama (misalnya filter keamanan, saldo, kuota, atau model tidak tersedia).
- Fallback tidak dijalankan setelah timeout, untuk menghindari kemungkinan request berbayar ganda.
- Studio Pose memproses pose satu per satu dan memakai provider alternatif yang berhasil untuk pose berikutnya.
- Error saldo fal.ai dikenali sebagai masalah billing, bukan error aplikasi.
- Respons upstream `ok: false` dengan HTTP 200 dikonversi menjadi error yang benar agar UI tidak salah membaca request sebagai sukses.
- Prompt pose menggunakan istilah framing yang lebih netral.
- Logo di navbar, sidebar, dan mode embed menggunakan asset transparan tanpa kotak gradasi atau tagline tambahan.

## Deploy
1. Unduh dan ekstrak ZIP versi 1.4.7.
2. Commit/push seluruh isi folder `MUJABOT-main` ke repository yang terhubung ke Vercel.
3. Pastikan Environment Variables provider yang ingin digunakan tersedia pada environment deployment.
4. Deploy ulang dari Vercel.
5. Setelah deploy, buka API Settings dan perhatikan bahwa `CONFIGURED` bukan indikator saldo atau kuota.

## Catatan billing
Fallback dapat mengirim permintaan ke provider alternatif yang secret-nya sudah terpasang. Setiap provider dapat memiliki biaya dan kebijakan billing sendiri. Saldo fal.ai yang habis tetap harus diisi pada akun fal.ai; aplikasi tidak dapat menambah saldo atau melewati moderasi provider.
