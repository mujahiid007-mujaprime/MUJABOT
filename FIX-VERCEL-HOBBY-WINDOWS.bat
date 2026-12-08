@echo off
setlocal
git rev-parse --show-toplevel >nul 2>&1
if errorlevel 1 (
  echo Jalankan file ini dari root repository MUJABOT hasil git clone.
  pause
  exit /b 1
)
echo Menghapus route lama yang tidak dipakai...
git rm -r --ignore-unmatch api/nexabot app/api api/image
if errorlevel 1 (
  echo Penghapusan gagal. Periksa status Git.
  pause
  exit /b 1
)
echo.
echo File yang terhapus sudah di-stage. Periksa daftar berikut:
git status --short
echo.
echo Jika sudah benar, jalankan:
echo git commit -m "Fix Vercel Hobby function limit"
echo git push origin main
pause
