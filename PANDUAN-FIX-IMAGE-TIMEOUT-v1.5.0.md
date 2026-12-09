# Perbaikan timeout gambar MUJABOT v1.5.0

## Mengapa diubah

Dokumentasi layanan menyatakan Nano Banana Pro 2.1 memproses gambar secara sinkron sekitar 30–60 detik. Versi sebelumnya membatalkan request pada detik ke-52 dan mengulang beberapa kali di dalam satu fungsi.

## Konfigurasi baru

- Upstream timeout: 90 detik.
- `maxDuration` endpoint `/api/engine/image`: 120 detik.
- Satu request upstream per invocation; tidak ada retry berulang di dalam fungsi.
- Timeout lokal tidak memicu fallback otomatis karena status kredit upstream belum diketahui.

## Yang perlu diperiksa di Vercel

1. Buka Project → Settings → Functions.
2. Pastikan **Fluid Compute** aktif. Vercel mendokumentasikan maksimum 300 detik untuk Hobby dengan Fluid Compute.
3. Deploy versi ini. `vercel.json` dan `api/engine/image.js` sudah menetapkan endpoint gambar pada 120 detik.
4. Pastikan `MUJABOT_ENGINE_KEY` dan `MUJABOT_ENGINE_BASE_URL` tetap tersedia untuk Production. Base URL yang disarankan adalah `https://nexabot.id`; kode menambahkan path API sendiri.

Jika Fluid Compute nonaktif, konfigurasi 120 detik dapat melebihi batas Hobby tanpa Fluid Compute (60 detik). Aktifkan Fluid Compute sebelum deploy.

## Catatan kredit

Jika muncul timeout lokal, jangan langsung mengirim ulang. Periksa riwayat dan saldo pada layanan terlebih dahulu. Timeout MUJABOT tidak selalu sama dengan respons gagal dari engine, sehingga status refund belum tentu diketahui.

Untuk kebutuhan gambar yang tidak boleh menunggu request sinkron, gunakan provider fal.ai atau Replicate yang sudah memakai antrean asinkron di aplikasi.
