# MUJABOT v1.5.0

## Perbaikan timeout Nano Banana Pro 2.1
- Menyesuaikan timeout upstream dari 52 menjadi 90 detik karena panduan API menyebut proses sinkron dapat memerlukan sekitar 30–60 detik.
- Menghapus retry berulang di dalam satu Vercel Function agar tidak melampaui batas eksekusi fungsi yang dikonfigurasi atau membuat permintaan berbayar ganda.
- Respons HTTP 503 dikembalikan langsung; fallback provider dapat berjalan dari aplikasi karena dokumentasi layanan menyatakan 503 tidak memotong kredit.
- Timeout lokal tidak memicu fallback otomatis karena status tagihan upstream belum dapat dipastikan. Aplikasi meminta pengguna memeriksa riwayat/kredit sebelum mengulang.
- Menambahkan log server yang hanya mencatat status, jenis error, durasi, dan status refund; prompt, foto, dan API key tidak dicatat.

## UX dan diagnostik
- Status MUJABOT AI diubah dari CONNECTED menjadi KEY VALID agar tidak disalahartikan sebagai tes generasi gambar langsung.
- Menambahkan penjelasan batas waktu 120 detik dan alternatif antrean asinkron fal.ai/Replicate pada Studio Pose.
- Memperjelas label tombol percobaan ulang.

## Batasan yang masih berlaku
- Endpoint Nano Banana Pro 2.1 pada dokumentasi yang diberikan bersifat sinkron, bukan job/queue. Dengan timeout upstream 90 detik, generasi yang memerlukan lebih dari 90 detik tetap dapat gagal. Untuk jaminan durasi lebih panjang, dibutuhkan endpoint gambar asinkron atau hosting dengan batas fungsi lebih panjang.
