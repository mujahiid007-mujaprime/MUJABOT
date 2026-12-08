# Panduan Update MUJABOT v1.4.6

1. Gunakan source v1.4.6 dari ZIP ini.
2. Pastikan source terbaru berada di repository `mujahiid007-mujaprime/MUJABOT`, branch `main`.
3. Hapus folder API lama yang disebutkan dalam `HAPUS-FILE-LAMA.txt`.
4. Pertahankan `api/image.js`, seluruh isi `api/engine/`, dan folder `server/`.
5. Commit penghapusan file lama dan perubahan v1.4.6 ke branch `main`.
6. Tunggu deployment otomatis Vercel berstatus Ready.
7. Uji Generate Gambar, Studio Pose, Generate Video, unduhan, dan alat watermark.

Environment Variables yang digunakan tetap:
- `MUJABOT_ENGINE_KEY`
- `MUJABOT_ENGINE_BASE_URL`
- Secret provider lain sesuai provider yang diaktifkan.

Jangan unggah ulang ZIP sebagai tambahan file tanpa menghapus folder lama di repository. GitHub tidak menghapus file yang tidak ada di ZIP.
