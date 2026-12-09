# MUJABOT v1.6.0 — Single async image engine

## Perubahan utama
- Mengganti generator gambar multi-provider dengan satu alur Replicate asynchronous.
- FLUX Schnell dipakai untuk text-to-image.
- FLUX Kontext Dev dipakai otomatis saat pengguna mengunggah gambar referensi.
- Menghapus fallback berantai antar-provider dan retry otomatis untuk membuat prediction baru.
- Menghapus handler lama Hugging Face, NexRouter, dan synchronous Nano Banana image engine.
- Status polling hanya memeriksa satu Job ID yang sama; tidak mengirim ulang permintaan generasi.
- Menambahkan batas timeout polling dan pesan Job ID agar pengguna tidak mengulang generate tanpa memeriksa status.
- Mengompresi foto referensi di browser untuk memperkecil payload dan mempercepat pengiriman.
- Studio variasi gambar dibatasi maksimal 4 gambar per batch dan berhenti jika ada masalah token, saldo, atau rate limit.
- Mengubah urutan menu menjadi Video, Gambar, Gambar & Deskripsi, Gambar to Deskripsi, Suara, dan AI Lainnya.
- Menambahkan AI Tools: caption, artikel, deskripsi produk, naskah video, ide konten, dan prompt AI.
- Memperbarui dokumentasi dan Environment Variables.

## Environment Variables
- `REPLICATE_API_TOKEN` untuk Generate Gambar.
- `MUJABOT_ENGINE_KEY` dan `MUJABOT_ENGINE_BASE_URL` untuk Generate Video.
- Gemini dan ElevenLabs tetap dimasukkan melalui API Settings.

## Catatan
Keberhasilan dan durasi tetap dipengaruhi validitas token, saldo, billing, batas akun, antrean model, jaringan, dan kebijakan provider. Sistem tidak dapat menjamin keberhasilan 100%; perubahan ini menghilangkan percobaan berantai dan menargetkan alur yang lebih cepat, sederhana, serta mudah didiagnosis.
