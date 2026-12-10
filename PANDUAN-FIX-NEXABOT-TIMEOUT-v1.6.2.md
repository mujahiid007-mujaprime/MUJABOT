# Panduan Fix Nano Banana Pro 2.1 (v1.6.2)

1. Pastikan `NEXA_API_KEY` tetap tersedia di Vercel Production.
2. Buka Project Settings → Functions dan pastikan Fluid Compute aktif.
3. Perbarui source proyek dengan isi ZIP v1.6.2 dan deploy ulang.
4. Pastikan deployment terbaru berstatus Ready.
5. Buka MUJABOT, lakukan hard refresh (`Ctrl + Shift + R`), lalu coba satu gambar terlebih dahulu.
6. Jika masih gagal, buka Vercel → Logs dan cari `[MUJABOT NexaBot]`. Versi ini mencatat durasi dan status timeout tanpa menampilkan API key atau isi prompt.

Catatan: Generate Gambar dan Deskripsi membuat setiap variasi secara berurutan. Untuk dua variasi, tunggu sampai pekerjaan pertama selesai sebelum pekerjaan kedua dimulai. Jangan klik Generate berulang kali ketika status masih berjalan.
