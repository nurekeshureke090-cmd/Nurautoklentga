# NurAuto — frontend + backend birgalikda (Vercel)

Bu hujjat **bitta domenda frontend ham, backend ham** ishlashi qanday tashkil etilganini tushuntiradi.

## Arxitektura

```
Brauzer
  │  fetch('/backend/auth/guest')            ← nisbiy yo'l, CORS yo'q
  ▼
Next.js (Vercel)  ── src/app/backend/[...path]/route.ts
  │   Express ilovasini shu funksiya ichida ishga tushiradi
  ▼
_backend/bundle.cjs   (esbuild bilan yig'ilgan butun backend)
  │   /backend/auth/guest → Express'dagi /auth/guest
  ▼
Express routerlari: /auth /youtube /settings /script /ai /jobs /image /audio /research …
```

- **Nega proksi?** Brauzer faqat bitta domenga murojaat qiladi → CORS, cookie va
  `redirect_uri` muammolari yo'q.
- **Nega bundle?** Vercel Next.js loyihasida `frontend/` dan tashqaridagi `node_modules`
  ko'rinmaydi. `frontend/scripts/build-backend.mjs` butun backendni (barcha runtime
  dependency'lari bilan) bitta `_backend/bundle.cjs` faylga yig'adi.
- **Nega `_backend/` `src` ichida emas?** Next webpack `src` ichidagi fayllarni o'z moduliga
  aylantirib, `createApp` eksportini yo'qotadi. Shuning uchun fayl ildizda turadi va
  runtime'da `await import(/* webpackIgnore: true */ …)` bilan yuklanadi.
  `next.config.ts` → `outputFileTracingIncludes` uni serverless funksiya ichiga qo'shadi.

## Vercel sozlamalari

| Sozlama | Qiymat |
| --- | --- |
| Root Directory | `frontend` |
| Install Command | `npm install` |
| Build Command | `npm run build` |
| Framework | Next.js |

`frontend` dagi `build` skripti: `node scripts/build-backend.mjs && next build`.
Skript backend dependency'lari yo'q bo'lsa, ularni o'zi o'rnatadi
(`npm install --omit=dev --omit=optional`).

## Env o'zgaruvchilari

| Kalit | Vazifasi |
| --- | --- |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | token imzosi (majburiy) |
| `GUEST_MODE=true` | loginsiz kirish (mehmon tokeni) |
| `GEMINI_API_KEY` | AI qadamlar (skript, tahlil, rasm) |
| `YOUTUBE_API_KEY` | Data API (kanal statistikasi, izohlar) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | server OAuth (refresh token) |
| `YOUTUBE_REDIRECT_URI` | `https://<domen>/backend/youtube/callback` (bo'sh bo'lsa Vercel'da domendan avtomatik) |
| `FRONTEND_URL`, `CORS_ORIGINS` | qaytish manzili va ruxsat etilgan originlar |
| `DB_DIR=/tmp` | SQLite joyi (serverless'da faqat `/tmp` yoziladi) |
| `SECRET_KEY` | YouTube ulanishi (refresh token) cookie'sini shifrlash — **majburiy**, o'zgartirilsa kanal qayta ulanadi |
| `OAUTH_STATE_SECRET` | YouTube OAuth `state` imzosi |

`NEXT_PUBLIC_API_URL` **bo'sh bo'lishi kerak** — u bo'sh bo'lsa frontend `/backend`
nisbiy proksisini ishlatadi.

## Serverless cheklovlari (halol ro'yxat)

| Nima | Holat |
| --- | --- |
| Skript / tahlil / AI matn | ✅ ishlaydi |
| YouTube Data API (kanal, videolar, izohlar) | ✅ ishlaydi |
| Google OAuth (implicit, brauzerda) | ✅ ishlaydi |
| SQLite (`better-sqlite3`) | ⚠️ native modul o'rnatilmaydi → `getDatabaseSafe()` `null` qaytaradi, API bazasiz rejimda ishlaydi (`queries.ts` — no-op statement'lar, `/auth/guest` — stateless JWT) |
| Fon navbati (`/jobs`, ffmpeg bilan video) | ⚠️ baza yo'q bo'lsa o'chadi; ffmpeg Vercel'da umuman yo'q — video brauzerda (Remotion) yig'iladi |
| YouTube ulanishini saqlash | ✅ baza bo'lmasa, refresh token AES-256-GCM bilan shifrlanib httpOnly cookie'da saqlanadi (`youtube.cookie-store.ts`) |

Doimiy baza + fon navbati + video render kerak bo'lsa: **Railway / Render / Fly.io**
(`backend` papkasini `npm run build && npm start`, `DB_DIR` ni doimiy diskka qo'ying) —
frontend esa Vercel'da qoladi, `NEXT_PUBLIC_API_URL=https://<backend-domen>` va
`CORS_ORIGINS=https://nurautoklentga.vercel.app` bilan.

## Diagnostika

```
GET /backend/health        → server tirikmi
GET /backend/capabilities  → qaysi env kalitlari bor (qiymatlarsiz)
```

## Lokal ishlash

```bash
npm --prefix backend install
npm --prefix backend run dev      # :4502
npm --prefix frontend run dev     # :3000, /backend → localhost:4502
```
