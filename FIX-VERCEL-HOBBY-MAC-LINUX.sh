#!/usr/bin/env bash
set -euo pipefail
git rev-parse --show-toplevel >/dev/null 2>&1 || {
  echo "Jalankan script ini dari root repository MUJABOT hasil git clone."
  exit 1
}
echo "Menghapus route lama yang tidak dipakai..."
git rm -r --ignore-unmatch api/nexabot app/api api/image
echo
echo "File yang terhapus sudah di-stage. Periksa daftar berikut:"
git status --short
echo
echo 'Jika sudah benar, jalankan:'
echo 'git commit -m "Fix Vercel Hobby function limit"'
echo 'git push origin main'
