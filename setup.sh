#!/usr/bin/env bash
#
# NurAuto — mahalliy ishga tushirish.
#
#   bash setup.sh
#
# Birinchi marta: .env fayllarini yaratadi, paketlarni o'rnatadi.
# Keyingi safar: to'g'ridan-to'g'ri ishga tushiradi.
#
# Login so'ralmaydi (GUEST_MODE=true).

set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

say()  { printf '\n\033[1;35m▸ %s\033[0m\n' "$1"; }
ok()   { printf '  \033[32m✓\033[0m %s\n' "$1"; }
warn() { printf '  \033[33m!\033[0m %s\n' "$1"; }
die()  { printf '\n\033[31m✗ %s\033[0m\n\n' "$1" >&2; exit 1; }

# ── Talablar ──
say "Talablar tekshirilmoqda"

command -v node >/dev/null 2>&1 || die "Node.js topilmadi. https://nodejs.org dan o'rnating (18 yoki yuqori)."

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 18 ] || die "Node.js $NODE_MAJOR eski. 18 yoki yuqori kerak."
ok "Node.js $(node -v)"

command -v npm >/dev/null 2>&1 || die "npm topilmadi."
ok "npm $(npm -v)"

if command -v ffmpeg >/dev/null 2>&1; then
  ok "ffmpeg $(ffmpeg -version 2>/dev/null | head -1 | awk '{print $3}')"
else
  warn "ffmpeg yo'q — video montaj ishlamaydi (qolgan hammasi ishlaydi)"
  warn "o'rnatish:  Linux: sudo apt install ffmpeg   macOS: brew install ffmpeg"
fi

# ── Maxfiy satrlar ──
rand() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    node -e 'console.log(require("crypto").randomBytes(32).toString("hex"))'
  fi
}

# ── backend/.env ──
say "Sozlamalar"

if [ -f backend/.env ]; then
  ok "backend/.env mavjud — tegilmadi"
  if ! grep -q '^GUEST_MODE=true' backend/.env; then
    warn "GUEST_MODE=true emas — login so'ralishi mumkin"
    warn "backend/.env ichida GUEST_MODE=true qilib qo'ying"
  fi
else
  GEMINI_KEY="${GEMINI_API_KEY:-}"
  if [ -z "$GEMINI_KEY" ] && [ -t 0 ]; then
    printf '\n  Gemini API kaliti (aistudio.google.com).\n'
    printf '  Bo'"'"'sh qoldirsangiz ham ishga tushadi, lekin AI qadamlari ishlamaydi.\n'
    printf '  Kalit: '
    read -r GEMINI_KEY || true
  fi

  cat > backend/.env <<ENVEOF
PORT=4502
NODE_ENV=development
FRONTEND_URL=http://localhost:3000

# Login'siz ishlatish — Google oynasi ko'rsatilmaydi
GUEST_MODE=true

JWT_SECRET=$(rand)
JWT_REFRESH_SECRET=$(rand)

GEMINI_API_KEY=${GEMINI_KEY}
MODEL=gemini-2.0-flash
IMAGE_MODEL=gemini-2.5-flash-image
ENVEOF
  ok "backend/.env yaratildi (GUEST_MODE=true)"
  [ -z "$GEMINI_KEY" ] && warn "Gemini kaliti bo'sh — keyin backend/.env ichiga qo'shishingiz mumkin"
fi

if [ -f frontend/.env.local ]; then
  ok "frontend/.env.local mavjud — tegilmadi"
else
  echo 'NEXT_PUBLIC_API_URL=http://localhost:4502' > frontend/.env.local
  ok "frontend/.env.local yaratildi"
fi

# ── Paketlar ──
if [ ! -d backend/node_modules ]; then
  say "Backend paketlari o'rnatilmoqda (bir necha daqiqa)"
  (cd backend && npm install --no-audit --no-fund)
  ok "backend tayyor"
else
  ok "backend paketlari mavjud"
fi

if [ ! -d frontend/node_modules ]; then
  say "Frontend paketlari o'rnatilmoqda (bir necha daqiqa)"
  (cd frontend && npm install --no-audit --no-fund)
  ok "frontend tayyor"
else
  ok "frontend paketlari mavjud"
fi

# ── Ishga tushirish ──
say "Ishga tushirilmoqda"

cleanup() {
  [ -n "${BE_PID:-}" ] && kill "$BE_PID" 2>/dev/null || true
  printf '\n  to'"'"'xtatildi\n\n'
}
trap cleanup EXIT INT TERM

(cd backend && npm run dev > /tmp/nurauto-backend.log 2>&1) &
BE_PID=$!

printf '  backend ko'"'"'tarilmoqda'
BE_UP=0
for i in $(seq 1 60); do
  if curl -fsS -m 2 http://localhost:4502/health >/dev/null 2>&1; then
    BE_UP=1; printf '\n'; ok "backend:  http://localhost:4502"
    break
  fi
  # nodemon crash bo'lsa jarayon tirik qoladi, shuning uchun logni ham tekshiramiz
  if grep -q 'app crashed' /tmp/nurauto-backend.log 2>/dev/null; then
    break
  fi
  printf '.'; sleep 1
done

if [ "$BE_UP" -eq 0 ]; then
  printf '\n'
  echo "--- backend logi (oxirgi 25 qator) ---"
  tail -25 /tmp/nurauto-backend.log
  echo "--------------------------------------"
  die "backend ishga tushmadi. Yuqoridagi xatoni menga yuboring."
fi

printf '\n'
printf '\033[1;32m  ┌──────────────────────────────────────────┐\033[0m\n'
printf '\033[1;32m  │  Oching:  http://localhost:3000          │\033[0m\n'
printf '\033[1;32m  │  Login so'"'"'ralmaydi — darhol ichidasiz    │\033[0m\n'
printf '\033[1;32m  │  To'"'"'xtatish:  Ctrl+C                     │\033[0m\n'
printf '\033[1;32m  └──────────────────────────────────────────┘\033[0m\n\n'

cd frontend && npm run dev
