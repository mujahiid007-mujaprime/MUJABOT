# MUJABOT v1.4.9

## Generate gambar
- Memperbaiki input foto referensi Hugging Face: data Base64 dikonversi menjadi Blob sebelum diproses SDK.
- Memperbaiki polling status dan hasil FLUX.3 Klein dengan jalur antrean yang sesuai endpoint model.
- Mengaktifkan parameter rasio untuk Gemini, FLUX.3 Klein edit, NexRouter edit, dan Hugging Face image-to-image.
- Menambah status fallback untuk respons provider 422, 500, dan 502.
- Membatasi pilihan rasio Omni Flash ke rasio yang didukung model.

## Watermark video
- Menambahkan mode crop untuk membuang bagian frame di luar area yang dipertahankan.
- Mempertahankan mode blur sebagai opsi terpisah.
- Menjelaskan bahwa crop mengubah komposisi video dan bukan AI inpainting.

## Vercel
- Mengunci runtime Node.js ke 24.x agar sesuai dengan pengaturan proyek dan menghindari pemilihan versi mayor yang berubah otomatis.
- Mempertahankan 10 Serverless Functions, di bawah batas 12 pada paket Hobby.
- Tidak ada perubahan ke Supabase BLK Meulaboh.

## Keamanan white-label
- Mengganti panduan internal yang menyebut penyedia engine dengan dokumentasi generik MUJABOT AI.
- Tidak menampilkan identitas penyedia engine pada antarmuka aplikasi.
