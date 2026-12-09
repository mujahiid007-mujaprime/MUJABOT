# Audit PERSIAPAN MUJABOT — v1.5.1

## Hasil pencocokan dokumentasi API dengan kode

| Bagian | Dokumentasi yang diberikan | Implementasi MUJABOT | Hasil |
|---|---|---|---|
| Endpoint generate gambar | `POST /api/v1/image` | `POST {baseUrl}/api/v1/image` | Sesuai |
| Autentikasi | Header `x-api-key: nxb_...` | Header `x-api-key` | Sesuai |
| Prompt | `prompt` wajib | `prompt` | Sesuai |
| Foto referensi | `images` berupa array data URL, maks. 10 | `images: [data:image/jpeg;base64,...]` | Sesuai untuk 1 foto Studio Pose |
| Rasio | `aspect` opsional: `auto`, `1:1`, `16:9`, `9:16`, `4:5`, `5:4`, `3:2`, `2:3` | Validasi dan pengiriman memakai nilai yang sama | Sesuai |
| Respons sukses | `image.url`, `width`, `height`, `model`, `aspect` | Membaca `payload.image.url` dan metadata | Sesuai |
| Status koneksi | `GET /api/v1/api/credit` dan `GET /api/v1/image` | Dipakai oleh `/api/engine/status` | Sesuai |
| Waktu proses | Sinkron, sekitar 30–60 detik | Sebelumnya dibatalkan setelah 52 detik | **Tidak sesuai** |

## Akar masalah yang ditemukan

Dokumentasi API menyatakan Nano Banana Pro 2.1 bekerja secara sinkron dan dapat memerlukan sekitar 30–60 detik. Kode v1.4.9 memasang `AbortSignal.timeout(52_000)`, sehingga permintaan dihentikan sebelum rentang waktu maksimum yang dijanjikan API. Selain itu, kode lama mencoba mengulang respons 503 di dalam satu Vercel Function. Pada konfigurasi lama, fungsi gambar juga dibatasi 60 detik.

## Perubahan v1.5.1

1. Timeout upstream dinaikkan dari 52 menjadi 90 detik; batas fungsi Vercel endpoint gambar dinaikkan dari 60 menjadi 120 detik.
2. Retry berulang dihapus dari satu Vercel Function. Respons 503 dikembalikan langsung karena dokumentasi API menyatakan 503 tidak memotong kredit; aplikasi dapat beralih ke provider alternatif.
3. Timeout lokal tidak otomatis memicu provider alternatif karena status proses dan tagihan upstream belum dapat dipastikan. Pengguna diminta memeriksa riwayat/kredit terlebih dahulu agar tidak terjadi generasi berbayar ganda.
4. Log server hanya mencatat status HTTP, jenis error, durasi, dan status refund. Prompt, foto, serta API key tidak dicatat.
5. Status sidebar diubah menjadi `KEY VALID`, karena pemeriksaan koneksi hanya memvalidasi autentikasi/saldo, bukan melakukan generasi gambar langsung.

## Konfigurasi Vercel yang perlu dipastikan

- `MUJABOT_ENGINE_KEY`: API key yang dibuat di dashboard layanan (format dokumentasi berawalan `nxb_`).
- `MUJABOT_ENGINE_BASE_URL`: gunakan origin HTTPS `https://nexabot.id`. Kode menambahkan path `/api/v1/image` dan `/api/v1/api/credit` sendiri.
- Kedua variable harus tersedia pada target `Production`, lalu lakukan redeploy setelah perubahan.
- Jangan menempelkan API key ke chat, source code frontend, atau `localStorage`.

## Persyaratan Vercel

Perubahan batas 120 detik memerlukan Fluid Compute. Fluid Compute tersedia pada paket Hobby dan secara default aktif pada proyek Vercel baru; jika proyek menonaktifkannya, aktifkan melalui Project Settings → Functions sebelum deployment. Vercel mendokumentasikan batas sampai 300 detik untuk Hobby dengan Fluid Compute.

## Batasan yang belum dapat dihilangkan hanya dengan perubahan kode

Endpoint gambar yang terlihat pada dokumentasi adalah sinkron dan tidak mengembalikan `job_id`. Fungsi Vercel endpoint gambar kini dikonfigurasi maksimum 120 detik. Dengan timeout upstream 90 detik, gambar yang memerlukan lebih dari 90 detik tetap dapat gagal. Untuk durasi yang benar-benar lebih panjang dibutuhkan endpoint gambar asinkron dari penyedia, atau runtime/hosting dengan batas eksekusi lebih tinggi. fal.ai dan Replicate di aplikasi menggunakan alur antrean asinkron dan dapat dipakai sebagai alternatif.

## Catatan kredit

Dokumentasi API menyebut HTTP 502 dari engine sebagai kegagalan generasi yang kreditnya dikembalikan, dan HTTP 503 sebagai layanan sementara tidak tersedia tanpa pemotongan kredit. Timeout lokal MUJABOT (HTTP 504) berbeda: koneksi dihentikan oleh fungsi MUJABOT sebelum memperoleh respons final dari engine, sehingga status kredit tidak dapat dipastikan dari respons tersebut. Periksa halaman riwayat/kredit layanan sebelum mengulang.


## Temuan lanjutan dari deployment v1.5.0 (9 Desember 2026)

- Log Vercel Production: route `/api/engine/image` menghasilkan `TimeoutError` setelah `90009 ms` pada deployment `dpl_5mJxQfWmd9Yuu9tmAzhZ7UcqEsXt`. Ini adalah batas `AbortSignal.timeout(90_000)` di kode MUJABOT, bukan bukti build gagal atau batas 120 detik Vercel terlampaui.
- Pemeriksaan endpoint status live: `configured=true`, `reachable=true`, `credit=3.8`, `imageCreditCost=0.5`, `imageModelAvailable=true`. Key dan saldo endpoint diterima; endpoint model melaporkan tersedia. Pemeriksaan GET bukan generasi langsung.
- Karena request POST sinkron tidak mengembalikan respons final dalam 90 detik, v1.5.1 memberi waktu upstream 270 detik di dalam batas fungsi 300 detik.
- Jika v1.5.1 tetap timeout, perlu eskalasi ke penyedia API atau beralih ke provider gambar asinkron. Kode MUJABOT tidak dapat memperbaiki proses upstream yang macet.
