# MUJABOT v1.4.6 — Perbaikan batas Vercel Hobby

## Diagnosis dari deployment Vercel

Deployment pada project `mujabot` dengan commit `26d229d` berhasil menjalankan `vite build`, lalu gagal pada tahap `patchBuild` dengan kode `exceeded_serverless_functions_per_deployment`.

Pesan Vercel: maksimal 12 Serverless Functions pada paket Hobby.

## Penyebab yang perlu dibereskan

Paket v1.4.5 yang bersih berisi 10 endpoint:
- 1 function `api/image.js`
- 9 function di `api/engine/`

Namun, source versi sebelumnya memiliki folder `api/nexabot/` (9 endpoint lama) dan `app/api/` (route lama). Upload ZIP sebagai file baru ke GitHub tidak otomatis menghapus file lama. Jika file lama tetap ada, Vercel menghitungnya bersama endpoint v1.4.5 sehingga jumlah function melewati batas 12.

## Hapus file/folder lama di repository GitHub

Hapus:
- `api/nexabot/` — seluruh folder
- `app/api/` — seluruh folder
- `api/image/` — seluruh folder lama jika masih ada

Jangan hapus:
- `api/image.js`
- `api/engine/`
- `server/`

## Cara paling ringkas jika repository sudah di-clone ke komputer

Salin file `FIX-VERCEL-HOBBY-WINDOWS.bat` (Windows) atau `FIX-VERCEL-HOBBY-MAC-LINUX.sh` (macOS/Linux) dari paket ini ke root repository hasil clone, lalu jalankan dari root repository.

Setelah itu, commit dan push penghapusan:
```bash
git status
git commit -m "Fix Vercel Hobby function limit"
git push origin main
```

## Jika memakai GitHub melalui browser

Buka repository `mujahiid007-mujaprime/MUJABOT`, branch `main`, lalu hapus file-file di folder `api/nexabot`, `app/api`, dan `api/image` (folder lama). Commit perubahan ke `main`.

## Verifikasi sebelum deployment

Folder `api/` harus berisi tepat 10 file JavaScript:
- `api/image.js`
- 9 file di `api/engine/`

Folder `api/nexabot/`, `api/image/`, dan `app/api/` tidak boleh tersisa. Setelah commit masuk ke `main`, Vercel akan membuat deployment baru otomatis.

## Catatan

Perbaikan ini tidak mengubah Supabase, database, atau fitur frontend. Endpoint gambar, video, unduhan, dan status pada v1.4.6 tetap menggunakan route baru `/api/engine/` dan `/api/image.js`.
