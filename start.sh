#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ ! -f .env ]]; then
  echo "Tạo .env từ .env.example và cấu hình Supabase trước."
  exit 1
fi
if [[ ! -d node_modules ]]; then npm ci; fi
npm run dev
