# Nurautoklentga — To‘liq Tahlil

**Repo:** https://github.com/nurekeshureke090-cmd/Nurautoklentga  
**Loyiha nomi:** NurAuto — AI YouTube Video Studio  
**Tahlil sanasi:** 2026-11-30  
**Tahlilchi:** Arena Agent (kodni to‘liq klonlab o‘rganish asosida)

---

## 1. Tezkor faktlar (Quick Facts)

| Maydon | Qiymat |
|---|---|
| To‘liq nom | `nurekeshureke090-cmd/Nurautoklentga` |
| Tavsif (description) | *(bo‘sh — GitHub’da yozilmagan)* |
| Homepage | https://nurautoklentga.vercel.app |
| Yaratilgan | 2026-11-29 19:06 UTC |
| Oxirgi push | 2026-11-30 02:36 UTC |
| Default branch | `main` (yagona branch, himoyasiz) |
| Holat | Public, fork emas, arxiv emas |
| Stars / Forks / Watchers | 0 / 0 / 0 |
| Issues / PR / Releases | 0 / 0 / 0 |
| Litsenziya fayli | **Yo‘q** (faqat `backend/package.json` da `"license": "MIT"` yozilgan) |
| Hajm (GitHub) | 364 KB |
| Fayllar | 161 ta kod fayli, jami 219 ta tree yozuvi |
| Kod hajmi | **22 795 qator** (TS/TSX/JS, lock-fayllarsiz) / 35 555 qator lock bilan |
| Asosiy til | TypeScript — 744 596 bayt (**~91%**) |
| Boshqa tillar | CSS 46 254, JavaScript 20 044, Shell 4 706, HTML 2 716 |
| Commitlar | **7 ta** (1 ta Initial + 1 ta ulkan + 5 ta kichik tuzatish) |
| Mualliflar | `claude` — 6 commit, `nurekeshureke090-cmd` — 1 commit |
| Egasi | `nurekeshureke090-cmd` (2026-07-22 da ochilgan, 8 ta public repo, 0 follower) |

### Til ulushi (GitHub Linguist)
```
TypeScript  744 596  ████████████████████████████████████████  ~91%
CSS          46 254  ██▌                                        ~6%
JavaScript   20 044  ██                                          ~2%
Shell         4 706  ▌                                           ~0.6%
HTML          2 716  ▌                                           ~0.3%
```

---

## 2. Bu nima? (What is it?)

**NurAuto** — g‘oyadan tayyor YouTube videoga qadar bo‘lgan to‘liq avtomatik quvur (pipeline):

```
Tadqiqot → AI Tahlil → G‘oyalar → Ssenariy → Miniatyura → Ovoz → Kadrlar → Montaj → Yuklash
 (Research) (Analysis) (Ideas)   (Script)   (Thumbnail)  (Audio) (Image)  (Video)  (Upload)
```

Foydalanuvchi YouTube kanalini ulaydi → tizim raqobatchilarni tahlil qiladi → AI video g‘oyalari chiqaradi → ssenariy yozadi → thumbnail taklif qiladi → Edge TTS bilan ovoz sintez qiladi → Gemini / Google Flow bilan kadrlar yaratadi → FFmpeg bilan kinematografik video montaj qiladi → YouTube’ga resumable upload orqali yuklaydi.

**Asosiy g‘oya:** bitta dashboard ichida 10 qadamlik “video zavodi”. Barcha UI o‘zbek tilida (`lang="uz"`, `translations.ts` — 583 qator).

**Nishalar (niches):** hozircha faqat 4 ta — `horror` (en), `horror_espanol` (es), `war_stories` (en), `history` (en). Har birida qidiruv kalit so‘zlari va 2 tadan raqobatchi kanal ID saqlangan (`niches.config.ts`).

---

## 3. Arxitektura

```
┌─────────────────────────────────────────────────────────────┐
│  FRONTEND  (Next.js 15, React 19, Tailwind 4)               │
│  https://nurautoklentga.vercel.app  •  :3000 (dev)          │
│  16 ta sahifa, PipelineContext (sessionStorage)             │
└──────────────────────┬──────────────────────────────────────┘
                       │  REST  (NEXT_PUBLIC_API_URL)
                       │  Bearer JWT + httpOnly refresh-cookie
┌──────────────────────▼──────────────────────────────────────┐
│  BACKEND  (Express 5, TypeScript ESM, SQLite)               │
│  :4502  •  /health  •  /api-docs (Swagger)                  │
│  13 ta modul, Jobs navbati, FFmpeg, Gemini/Groq/Edge-TTS    │
└───────┬───────────────┬───────────────┬─────────────────────┘
        │               │               │
   SQLite DB      Google API'lar    FFmpeg + storage/
   nurauto.db     Gemini, YouTube   (mp4/mp3/png)
                  Data API, OAuth

┌─────────────────────────────────────────────────────────────┐
│  CHROME EXTENSION  (Manifest V3) — "NurAuto Flow Bridge"    │
│  flow.google.com avtomatlashtirish (public API yo'q)        │
│  background.js (orkestrator) → flow-agent.js (DOM)          │
└─────────────────────────────────────────────────────────────┘
```

### 3.1. Texnologiyalar

**Backend** (`backend/package.json` — `nurauto-backend@1.0.0`, Node ≥18, ESM):
- `express@5.2.1`, `better-sqlite3@13`, `jsonwebtoken`, `passport` + `passport-google-oauth20`
- `@google/genai@2.15` (Gemini), `groq-sdk@1.5` (Groq — zaxira AI)
- `edge-tts-universal@1.4` (Microsoft Edge TTS — bepul ovoz)
- `fluent-ffmpeg@2.1` (video montaj, tizimda `ffmpeg` kerak)
- `multer` (fayl upload), `zod` (validatsiya), `swagger-jsdoc` + `swagger-ui-express`
- `cors`, `cookie-parser`, `express-session`, `dotenv`, `uuid`, `form-data`, `oauth`, `google-auth-library`
- Dev: `tsx`, `nodemon`, `typescript@7`, `ts-node`

**Frontend** (`frontend/package.json` — `nurauto-frontend@1.0.0`):
- `next@15.3`, `react@19.1`, `react-dom@19.1`
- `tailwindcss@4.1` (+ `@tailwindcss/postcss`), `framer-motion@13`, `lucide-react@0.487`
- `react-hot-toast`, `clsx`, `dompurify` + `isomorphic-dompurify` (XSS himoya)
- Dev: `eslint@9`, `eslint-config-next`, `typescript@5.9`

**Extension** (`extension/manifest.json` — Manifest V3):
- Permissions: `tabs`, `scripting`, `storage`
- Host: `flow.google.com`, `labs.google`, `pyksel.com.uz`, `*.vercel.app`, `localhost`

### 3.2. Papka tuzilishi

```
Nurautoklentga/
├── README.md                  (61 qator — qisqa, o‘zbekcha)
├── setup.sh                   (152 qator — 1 buyruqli ishga tushirish)
├── .gitignore                 (71 qator — .env, storage, *.mp4, *.db himoyalangan)
├── backend/
│   ├── .env.example
│   ├── nodemon.json
│   ├── package.json / package-lock.json (4278 qator)
│   ├── tsconfig.json          (strict: true, noUnusedLocals, NodeNext)
│   └── src/
│       ├── app.ts             (227 qator — Express app, CORS, rate-limit, jobs)
│       ├── server.ts          (61 qator — graceful shutdown, DB init)
│       ├── config/            (environment.ts — env validatsiya)
│       ├── database/          (index, migrations, queries, settings)
│       ├── middlewares/       (csrf, errorHandler, validator)
│       ├── swagger/           (OpenAPI 3.0)
│       ├── types/             (umumiy tiplar)
│       ├── utils/             (logger, helpers)
│       └── modules/           (13 modul — pastda)
├── frontend/
│   ├── .env.example           (NEXT_PUBLIC_API_URL)
│   ├── next.config.ts         (CSP, security headers, remote images)
│   ├── package.json / package-lock.json (6876 qator)
│   └── src/
│       ├── app/               (16 sahifa — pastda)
│       ├── components/        (animations×11, dashboard×5, layout×2, providers×3, ui×6)
│       ├── context/           (AuthContext, PipelineContext)
│       ├── hooks/             (useApi)
│       ├── lib/               (api.ts 892, demo.ts 546, translations.ts 583, security.ts 246, flow-extension.ts 223…)
│       └── types/             (389 qator)
└── extension/
    ├── README.md              (82 qator — o‘rnatish yo‘riqnomasi)
    ├── manifest.json
    ├── background.js          (279 qator — batch 20→8→4→2, tab pool 1–5)
    ├── bridge.js              (63 qator — NurAuto ↔ extension ko‘prigi)
    ├── flow-agent.js          (230 qator — Flow DOM boshqaruvi)
    ├── selectors.js           (88 qator — barcha DOM selektorlar shu yerda)
    └── popup.html / popup.js  (sozlamalar oynasi)
```

---

## 4. Backend — 13 modul

| # | Modul | Vazifasi | Asosiy fayllar | Hajm |
|---|---|---|---|---|
| 1 | **auth** | Google OAuth, JWT (15m access / 30d refresh), sessiyalar, guest/dev-login | `auth.service.ts` 305, `auth.controller.ts` 263, `auth.routes.ts` 186, `jwt.ts`, `passport.ts` | ~1 000 qator |
| 2 | **youtube** | Kanal ulash, statistika, videolar, analytics, **resumable upload** | `youtube.controller.ts` 580, `youtube.service.ts` 557, `youtube.routes.ts` 231, `youtube.oauth.ts` 150 | ~1 600 qator |
| 3 | **research** | Nishani tahlil: YouTube search → statistika → raqobatchilar → keyword/title pattern | `research.service.ts` **732** (eng katta backend fayl) | ~1 100 qator |
| 4 | **ai** | Gemini/Groq klientlar, research tahlili | `gemini.client.ts` 266, `groq-client.ts` 172, `analysis.service.ts` 186 | ~800 qator |
| 5 | **video-ideas** | AI g‘oya generatsiya + skorlash (scorer) | `video-ideas.service.ts` 267, `video-idea.scorer.ts` 139 | ~700 qator |
| 6 | **script** | Ssenariy yozish (prompt shablon bilan) | `script.service.ts` 146, `prompts/script.prompt.ts` 122 | ~450 qator |
| 7 | **thumbnail** | Miniatyura konsepsiyasi | `thumbnail.service.ts` 120, `prompts/thumbnail.prompt.ts` 107 | ~400 qator |
| 8 | **audio** | Edge TTS ovoz sintezi (chunk + retry), demo, tillar/ovozlar ro‘yxati | `audio.service.ts` 322, `audio.routes.ts` 126 | ~650 qator |
| 9 | **image** | Gemini rasm generatsiya (concurrency), Flow orqali upload qabul qilish | `image.service.ts` 265, `image.controller.ts` 255 | ~650 qator |
| 10 | **video** | FFmpeg montaj: 10 kamera harakati, crossfade, rang gradatsiya, CRF 19 | `video.service.ts` **684** | ~850 qator |
| 11 | **jobs** | Fon navbati (Cloudflare 100s timeout chetlab o‘tish) | `jobs.service.ts` 165 | ~300 qator |
| 12 | **model-settings** | Aktiv rasm modeli tanlash + fallback zanjiri | `model-settings.core.ts` 97, `model-settings.routes.ts` 164 | ~260 qator |
| 13 | **support** | Foydalanuvchi xabarlari + client-error log | `support.service.ts` 61 | ~220 qator |

**Jami backend API:** ~40 ta endpoint (`/auth/*`, `/youtube/*`, `/research/*`, `/ai/*`, `/video-ideas/*`, `/script/*`, `/thumbnail/*`, `/image/*`, `/audio/*`, `/video/*`, `/jobs/*`, `/model-settings/*`, `/support/*`, `/health`, `/api-docs`).

### 4.1. Ma’lumotlar bazasi (SQLite, `better-sqlite3`, sinxron)

`migrations.ts` — 5 ta jadval, avtomatik yaratiladi (`CREATE TABLE IF NOT EXISTS`):

| Jadval | Maydonlar (qisqa) |
|---|---|
| `users` | id, google_id UNIQUE, email UNIQUE, name, avatar |
| `sessions` | id, user_id FK, refresh_token, expires_at (365 kun) |
| `youtube_accounts` | id, user_id FK, channel_id UNIQUE, channel_name, access_token, refresh_token, token_expiry |
| `jobs` | id, kind (audio/image/video), status, progress/total, payload JSON, result JSON, error, user_id FK |
| `support_messages` | id, user_id FK (SET NULL), email, category, subject, message, status |

Indekslar: `sessions(user_id, refresh_token)`, `users(google_id, email)`, `youtube_accounts(user_id, channel_id)`, `jobs(user_id, status)`, `support_messages(user_id, status)`. Triggerlar: `updated_at` avtomatik yangilanishi.

> **Izoh:** `settings` jadvali yo‘q — `model-settings` alohida `settings.ts` orqali (ehtimol `key-value` jadval) ishlaydi, lekin `migrations.ts` da ko‘rinmaydi — tekshirish kerak.

### 4.2. Auth tizimi (4 xil kirish)

1. **Google OAuth** (`passport-google-oauth20`, scope: `profile, email`) — asosiy yo‘l. Kalit bo‘lmasa strategiya ro‘yxatdan o‘tmaydi, server ishga tushaveradi (503 javob beradi).
2. **JWT** — access 15 daqiqa (Bearer), refresh 30 kun (httpOnly cookie, `path=/auth/refresh`, 365 kun DB sessiya). Refresh rotation race himoyasi: in-flight dedupe.
3. **Guest rejimi** (`POST /auth/guest`, faqat `GUEST_MODE=true`) — bitta umumiy `guest@nurauto.local` foydalanuvchi. `setup.sh` shu rejimda ishga tushadi.
4. **Dev-login** (`GET /auth/dev-login?key=...`, faqat `DEV_LOGIN_KEY` o‘rnatilgan bo‘lsa) — `crypto.timingSafeEqual` bilan tekshiriladi, noto‘g‘ri bo‘lsa 404 (mavjud emasdek).

### 4.3. AI qatlami

- **Gemini** (`@google/genai`): matn uchun `gemini-2.0-flash` (`.env` da `MODEL`), rasm uchun `gemini-2.5-flash-image` (`IMAGE_MODEL`). Kalit bo‘lmasa server ishga tushadi, faqat AI chaqirilganda xato beradi (`ensureConfigured()`).
- **Groq** (`groq-sdk`): zaxira matn modeli. Kalit bo‘lmasa constructor xato beradi — lekin hozircha asosiy oqimda ishlatilayotgani aniq emas.
- **Rasm fallback zanjiri** (`model-settings.core.ts`): `gemini-2.5-flash-image → gemini-3.1-flash-image → gemini-3.1-flash-lite-image → gemini-3-pro-image`. 404 bo‘lsa keyingi modelga avtomatik o‘tadi, boshqa xatoda (rate-limit) to‘xtaydi.
- **Promptlar:** `script/prompts/`, `thumbnail/prompts/`, `video-ideas/prompts/` — har biri alohida faylda, o‘zbek/ingliz aralash izohlar bilan.

### 4.4. Media quvuri

**Ovoz (Edge TTS):** `edge-tts-universal` — matn chunk’larga bo‘linadi, har chunk retry bilan sintez qilinadi, keyin birlashtiriladi. Tillar: en, ru, es (+ boshqalar `VOICES` da). Demo ovoz, ovozlar ro‘yxati (`VoicesManager`), rate/volume/pitch sozlamalari.

**Rasm:** Ikki yo‘l:
- **Google Flow (asosiy)** — foydalanuvchining o‘z krediti, Chrome extension orqali. Promptlar 20 talik batchda, limit bo‘lsa 8 → 4 → 2 ga tushadi, 20 soniya kutadi. Birinchi 3 kadr Veo video bo‘lishi mumkin.
- **Server Gemini (zaxira)** — API kaliti bilan, faqat rasm. Concurrency bilan parallel generatsiya (`mapWithConcurrency`).

**Video (FFmpeg):** `video.service.ts` — 10 ta kinematografik kamera harakati: `push-in, pull-out, pan-right, pan-left, drift-up, drift-down, diagonal-tl, diagonal-br, slow-orbit, breathe`. Cubic easing, segmentlar orasida `xfade` (0.6s crossfade), kino rang gradatsiyasi, CRF 19, max 400 segment. Veo kliplari rasmlar bilan aralashtirib birlashtiriladi. Path traversal himoyasi: faqat `storage/` ichidagi fayllar qabul qilinadi.

**YouTube upload:** Resumable model — brauzer video faylni to‘g‘ridan-to‘g‘ri Google serverlariga PUT qiladi (server orqali o‘tmaydi → Cloudflare 100s timeoutga tushmaydi). Scope: `youtube.upload` + `youtube.readonly`. Sessiya URL normalizatsiyasi (`youtube.session-url.ts`).

### 4.5. Jobs navbati (Cloudflare 100s muammosi uchun)

Uzun generatsiyalar (audio/image/video) 100 soniyadan uzun davom etadi → Cloudflare 524 xato beradi. Yechim: `POST /jobs/:kind/start` darhol `jobId` qaytaradi, ish fonda davom etadi, frontend `GET /jobs/:id` ni polling qiladi. Bir vaqtda **bitta** ish (1 yadroli VPS uchun). Server qayta ishga tushsa, yarim qolgan ishlar `failed` deb belgilanadi.

### 4.6. Xavfsizlik (backend)

- Rate-limit: umumiy 100 req/daq, YouTube upload 10 req/daq (IP bo‘yicha, **memory Map** — restartda yo‘qoladi, multi-instance da ishlamaydi).
- CORS: `pyksel.com.uz`, `localhost:3000/5173` + `CORS_ORIGINS` env (Vercel domeni qo‘shish uchun).
- CSRF middleware **olib tashlangan** (izohda sababi yozilgan: Bearer token CSRF-immune, cookie SameSite=lax).
- Swagger: `/api-docs` (OpenAPI 3.0, BearerAuth).
- Error handler + notFound handler, logger (`utils/logger.ts` 121 qator).
- `tsconfig.json`: `strict: true`, `noUnusedLocals`, `noUnusedParameters`, `noImplicitReturns` — qattiq rejim.

---

## 5. Frontend — 16 sahifa

| Sahifa | Yo‘l | Hajm | Vazifasi |
|---|---|---|---|
| Landing | `/` | 140 qator | Marketing sahifa (3 qadam, 6 feature) |
| Login | `/login` | 202 qator | Google login + guest rejimi |
| OAuth callback | `/auth/callback` | 115 qator | Token qabul qilish |
| Dashboard | `/dashboard` | 228 qator | 10 qadam progress, statistika, keyingi qadam |
| YouTube | `/dashboard/youtube` | 324 qator | Kanal ulash, statistika, videolar |
| Tadqiqot | `/dashboard/research` | 210 qator | Nisha tanlash, raqobatchi tahlili |
| AI Tahlil | `/dashboard/analysis` | 246 qator | Research natijasini AI tahlili |
| G‘oyalar | `/dashboard/ideas` | 260 qator | Reytingli video g‘oyalari |
| Ssenariy | `/dashboard/script` | 276 qator | Ssenariy generatsiya/tahrir |
| Miniatyura | `/dashboard/thumbnail` | 335 qator | Thumbnail konsepsiyalari |
| Ovoz studiyasi | `/dashboard/audio` | **774 qator** | TTS, ovoz tanlash, demo, player |
| Vizual studiya | `/dashboard/image` | **993 qator** (eng katta frontend fayl) | Rasm generatsiya, Flow Bridge, upload |
| Video studiya | `/dashboard/video` | 643 qator | FFmpeg montaj, preview |
| Yuklash | `/dashboard/upload` | 598 qator | YouTube resumable upload (progress bilan) |
| Sozlamalar | `/dashboard/settings` | 238 qator | Rasm modeli tanlash/test |
| Support | `/support` | 300 qator | Xabar yuborish |

**Komponentlar:** 11 ta loader animatsiya (`AnalysisLoader`, `AudioLoader`, … — har qadam uchun alohida), 5 ta dashboard komponenti, Sidebar/Header, 3 ta provider (ErrorBoundary, Toast, GlobalErrorLogging), 6 ta UI (Button, Card, Input, Badge, Skeleton, PageTransition).

**State:** `PipelineContext` — 12 ta holat (youtubeChannel → upload), `sessionStorage` da saqlanadi (`nurauto_pipeline_*`). `AuthContext` — user, login/logout, refresh-cookie orqali avtomatik qayta kirish (365 kun).

**API klient** (`lib/api.ts` 892 qator): `apiFetch` wrapper (timeout 60s, rate-limit 30/daq, demo-mode, token refresh retry), 10 ta API obyekti (`authApi`, `youtubeApi`, `researchApi`, `aiApi`, `videoIdeasApi`, `scriptApi`, `thumbnailApi`, `audioApi`, `imageApi`, `jobsApi`, `videoApi`, `uploadApi`, `modelSettingsApi`). Media URL helperlari (`audioFileUrl`, `imageFileUrl`, `videoFileUrl`) — production proxy (`/api/`) va dev (`:4502`) ni avtomatik ajratadi.

**Demo rejimi:** `NEXT_PUBLIC_DEMO=1` bo‘lsa backend’ga bormasdan mock ma’lumot qaytaradi (`demo.ts` 546 qator, demo user: Shuhrat Madaminov, kanal: “Qorong‘u Hikoyalar”, 128K obunachi). Faqat lokal visual QA uchun.

**Xavfsizlik (frontend):** `security.ts` — XSS sanitize, open-redirect himoya, token saqlash (localStorage/sessionStorage “remember me” bilan), client rate-limit. `next.config.ts` — CSP (`script-src 'unsafe-inline' 'unsafe-eval'` — zaif joy), `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, remote images faqat `*.googleusercontent.com`.

---

## 6. Chrome Extension — Flow Bridge

**Nega kerak?** `flow.google.com` da public API yo‘q (Google AI Pro/Ultra faqat web uchun). Brauzer same-origin policy boshqa sayt formasini to‘ldirishga ruxsat bermaydi. Extension — qonuniy yechim.

```
NurAuto sahifasi
  │ window.postMessage
  ▼
bridge.js (content script)
  │ chrome.runtime port
  ▼
background.js (orkestrator — batch, navbat, tab pool)
  │ chrome.tabs.sendMessage
  ▼
flow-agent.js (flow.google.com ichida)
  │ prompt yozadi → Generate bosadi → natijani base64 qiladi
  ▼
NurAuto backend (/image/upload, /image/upload-video)
```

- **Batch mantiq:** 20 → limit bo‘lsa 8 → 4 → 2, har limitdan keyin 20s kutish.
- **Parallel:** default 3 ta Flow oynasi (popup orqali 1–5).
- **Selektorlar:** hammasi `selectors.js` da (promptInput, submitButton, resultMedia, loadingIndicator, modeSelector + RATE_LIMIT_PHRASES). Google UI o‘zgarsa faqat shu fayl yangilanadi. Foydalanuvchi popup orqali override ham qila oladi.
- **Tayyor zip:** `frontend/public/extension/nurauto-flow-extension.zip` (11 956 bayt) — foydalanuvchi yuklab oladi.

---

## 7. Git tarixi

```
781dcf9  2026-11-30 02:36  Claude  Bitta buyruq bilan mahalliy ishga tushirish: setup.sh (+175/-4)
c2cdf28  2026-11-30 02:18  Claude  Google kalitlarisiz ham server ishga tushsin (+27/-2)
399d4b7  2026-11-30 02:14  Claude  Mehmon rejimi: Google login'siz ishlatish imkoni (+103/-2)
5d8feb1  2026-11-30 01:46  Claude  Google'siz test kirishi uchun dev-login endpointi (+87)
1f4ed4d  2026-11-30 01:37  Claude  Vercel'ga frontend joylash uchun tayyorlash (+14/-1)
09d891d  2026-11-30 01:33  Claude  NurAuto — to'liq loyiha: backend, frontend, Flow kengaytmasi (+35 534/-1) ← 99% kod shu yerda
6b28f86  2026-11-29 19:06  nurekeshureke090-cmd  Initial commit (README)
```

**Xulosa:** butun loyiha deyarli bir kunda (2026-11-29 → 2026-11-30, ~7 soat) yozilgan. 1 ta ulkan commit (161 fayl, 35 534 qator) + 5 ta kichik tuzatish. Bu AI yordamida (Claude) tez prototip qilinganini ko‘rsatadi — afzallik: tezlik, kamchilik: review/test jarayoni deyarli bo‘lmagan.

---

## 8. Kuchli tomonlar (Strengths)

1. **To‘liq vertikal:** tadqiqotdan yuklashgacha bitta mahsulot — kam uchraydigan to‘liqlik.
2. **Real muammolarni hal qilish:** Cloudflare 100s timeout → Jobs navbati; Flow API yo‘qligi → Extension; model 404 → fallback zanjiri; refresh race → dedupe. Har bir yechim izohda tushuntirilgan.
3. **TypeScript strict:** backend `strict + noUnusedLocals + noImplicitReturns`, frontend `strict + noUncheckedIndexedAccess`.
4. **Xavfsizlik ongi:** `.gitignore` da `.env`, `storage/`, `*.mp4`, `*.db` himoyalangan; `timingSafeEqual` dev-login uchun; path traversal himoyasi video xizmatida; CSP + security headers; DOMPurify.
5. **Ishga tushirish oson:** `setup.sh` — Node tekshiradi, `.env` yaratadi (JWT secret avtomatik `openssl rand`), paket o‘rnatadi, backend kutadi, frontend ochadi. Guest rejimi bilan kalitsiz ham ochiladi.
6. **O‘zbek tilida to‘liq UI:** landing, dashboard, barcha sahifalar, xato xabarlari — mahalliy bozor uchun tayyor.
7. **Swagger hujjat:** har bir route JSDoc bilan, `/api-docs` da ko‘rinadi.
8. **Demo rejimi:** backend’siz UI’ni ko‘rish mumkin (`NEXT_PUBLIC_DEMO=1`) — dizayn tekshirish uchun qulay.
9. **Extension selektorlari markazlashgan:** buzilsa bitta fayl tuzatiladi.
10. **Resumable upload:** katta videolar server orqali o‘tmaydi — arzon va ishonchli.

---

## 9. Zaif tomonlar va risklar (Weaknesses / Risks)

### 9.1. Xavfsizlik — KRITIK

| # | Muammo | Joy | Xavf |
|---|---|---|---|
| S1 | **Default JWT secret** — `JWT_SECRET` bo‘lsa `'default_jwt_secret'` ishlatiladi | `config/environment.ts:13-14` | Env unutulsa, har kim token soxtalashtirib kiradi. **Production’da o‘chirish shart.** |
| S2 | **GUEST_MODE=true** — serverga yeta olgan HAR KIM to‘liq kirish oladi (bitta umumiy guest user) | `auth.controller.ts:guestLogin`, `setup.sh` | Internetga ochiq serverda yoqilsa — hisoblar, YouTube tokenlari o‘g‘irlanadi. Faqat localhost uchun. |
| S3 | **DEV_LOGIN_KEY** — Google bypass, test user (`test@nurauto.local`) | `auth.controller.ts:devLogin` | Kalit oqsa — to‘liq bypass. `.env.example` da “tekshirish tugagach olib tashlang” deb yozilgan, lekin kodda o‘chirish yo‘q. |
| S4 | **CSP zaif:** `script-src 'unsafe-inline' 'unsafe-eval'`, `connect-src` da `http://162.35.181.170:4502` (hardcoded IP) | `next.config.ts` | XSS dan himoya deyarli yo‘q; IP o‘zgarsa frontend buziladi. |
| S5 | **Access token localStorage/sessionStorage da** | `security.ts` | XSS bo‘lsa token o‘g‘irlanadi (httpOnly emas). Refresh cookie httpOnly — yaxshi, lekin access token emas. |
| S6 | **YouTube refresh_token DB da ochiq matnda** | `youtube_accounts` jadvali | DB fayl oqsa — YouTube hisoblari qo‘lga tushadi. Shifrlash yo‘q. |
| S7 | **Rate-limit memory Map** | `app.ts` | Restartda yo‘qoladi, multi-instance da ishlamaydi, IP spoof mumkin. |
| S8 | **CORS da hardcoded `pyksel.com.uz`** | `app.ts` | Domen o‘zgarsa kod o‘zgartirish kerak (CORS_ORIGINS bor, lekin default hali ham hardcoded). |

### 9.2. Sifat va testlar

| # | Muammo |
|---|---|
| Q1 | **Testlar umuman yo‘q** — `*.test.*`, `*.spec.*`, jest/vitest topilmadi. `package.json` da `test` script ham yo‘q. |
| Q2 | **CI/CD yo‘q** — `.github/workflows` yo‘q. Har push da type-check/lint avtomatik tekshirilmaydi. |
| Q3 | **Lint sozlanmagan** — frontend da `eslint` bor, lekin backend da yo‘q; `lint` script faqat frontend da. |
| Q4 | **Katta fayllar:** `image/page.tsx` 993 qator, `globals.css` 1228 qator, `api.ts` 892 qator, `research.service.ts` 732 qator — bo‘lish kerak. |
| Q5 | **Monolit commit** — 35 534 qator bitta commitda. Review imkonsiz, revert qiyin, blame foydasiz. |
| Q6 | **Litsenziya fayli yo‘q** — `LICENSE` fayl yo‘q, faqat package.json da MIT. GitHub “No license” ko‘rsatadi. |
| Q7 | **Repo metadata bo‘sh** — description, topics, social preview yo‘q. |
| Q8 | **README qisqa** — 61 qator, arxitektura diagrammasi, API ro‘yxati, troubleshooting yo‘q. |
| Q9 | **`console.log` qoldiqlar** — `database/index.ts`, `migrations.ts` da (logger o‘rniga). |
| Q10 | **Hardcoded qiymatlar:** `162.35.181.170` IP (3 faylda), `pyksel.com.uz` domeni (5+ faylda), demo user email (`shuhratmadaminov509@gmail.com` — shaxsiy ma’lumot repo’da!). |

### 9.3. Masshtab va ishonchlilik

| # | Muammo |
|---|---|
| M1 | **SQLite bitta fayl** (`nurauto.db`) — bir vaqtda bitta yozuvchi, backup yo‘q, VPS o‘lsa ma’lumot yo‘qoladi. |
| M2 | **Jobs bitta jarayonda, bitta ish** — server restart bo‘lsa navbat yo‘qoladi (failed deb belgilanadi — yaxshi, lekin davom etmaydi). |
| M3 | **Storage lokal diskda** (`storage/`) — CDN yo‘q, disk to‘lsa to‘xtaydi, `.gitignore` da lekin backup strategiyasi yo‘q. |
| M4 | **FFmpeg tizimga bog‘liq** — Docker yo‘q, har serverda qo‘lda o‘rnatish kerak. |
| M5 | **YouTube API kvotasi** — Research har safar 50 video × statistika so‘raydi; kvota (10 000 unit/kun) tez tugashi mumkin, cache yo‘q. |
| M6 | **Edge TTS bepul, lekin limitli** — Microsoft rasmiy API emas, to‘satdan to‘xtashi mumkin. |

### 9.4. Huquqiy / platforma risklari

| # | Muammo |
|---|---|
| L1 | **Flow avtomatlashtirish** — Google ToS bo‘yicha avtomatlashtirilgan kirish taqiqlanishi mumkin; extension bloklanishi yoki akkaunt cheklanishi riski. |
| L2 | **Selektorlar mo‘rt** — Google UI o‘zgarsa extension buziladi (muallif o‘zi `selectors.js` da ogohlantirgan). |
| L3 | **YouTube API audit** — `youtube.upload` scope uchun Google audit talab qilishi mumkin (test rejimida 100 ta video/kun limit). |
| L4 | **Demo email repo’da** — `demo.ts` da shaxsiy Gmail manzili ochiq yozilgan (spam/phishing riski). |

---

## 10. Egasi boshqa reporalari bilan bog‘liqlik

`nurekeshureke090-cmd` ning 8 ta public repo’si:

| Repo | Til | Yangilangan | Tavsif |
|---|---|---|---|
| **Nurautoklentga** | TypeScript | 2026-11-30 | *(bo‘sh)* — **hozirgi, eng yangi** |
| Yutupchi | — | 2026-09-16 | *(bo‘sh)* — hozirgi ishchi repo (deyarli bo‘sh, faqat README) |
| Donate-bot | HTML | 2026-10-28 | *(bo‘sh)* |
| Ferma | JavaScript | 2026-11-09 | *(bo‘sh)* |
| autoutube | — | 2026-07-25 | AI-powered YouTube automation platform |
| nurauto | Python | 2026-07-25 | AI YouTube Video Studio (eski prototip) |
| NurAutomatizaciya | Python | 2026-07-25 | *(bo‘sh)* |
| youtube-ai-studio | Python | 2026-07-25 | *(bo‘sh)* |

**Xulosa:** `nurauto` (Python) → `youtube-ai-studio` → `autoutube` → `NurAutomatizaciya` — eski Python prototiplari. **Nurautoklentga — ularning TypeScript da to‘liq qayta yozilgan (rewrite) versiyasi**, eng to‘liq va zamonaviy. `.gitignore` da “Python (eski Streamlit prototipidan qolgan)” deb yozilgani ham shuni tasdiqlaydi.

**Yutupchi bilan bog‘liqlik:** hozirgi ishchi repo `Yutupchi` deyarli bo‘sh (1 ta README, 1 ta commit). Nurautoklentga undan mustaqil, lekin g‘oyasi bir xil (YouTube avtomatlashtirish). Agar Yutupchi Nurautoklentga’ni davom ettirish uchun ochilgan bo‘lsa — hozircha unga hech narsa ko‘chirilmagan.

---

## 11. Ishga tushirish (README + setup.sh asosida)

### 11.1. Tezkor (setup.sh)
```bash
git clone https://github.com/nurekeshureke090-cmd/Nurautoklentga.git
cd Nurautoklentga
bash setup.sh
# → backend/.env yaratiladi (GUEST_MODE=true, JWT avtomatik)
# → npm install (backend + frontend)
# → backend :4502, frontend :3000 ochiladi, login so'ralmaydi
```

### 11.2. Qo‘lda
```bash
# Talablar: Node ≥18, ffmpeg (sudo apt install ffmpeg)
cd backend && npm install && cp .env.example .env   # .env ni to'ldiring
npm run dev                                           # :4502

cd frontend && npm install && cp .env.example .env.local && npm run dev  # :3000
```

### 11.3. Extension o‘rnatish
1. `extension/` papkasini zip dan chiqarish
2. `chrome://extensions` → Developer mode → Load unpacked
3. `flow.google.com` ga kirish
4. NurAuto Rasm studiyasida “Flow Bridge ulandi” ko‘rinadi

### 11.4. Production (Vercel)
- Frontend: Vercel’ga deploy (`NEXT_PUBLIC_API_URL` = backend URL)
- Backend: alohida VPS (SQLite + FFmpeg + storage kerak — Vercel serverless ga mos emas)
- `CORS_ORIGINS` ga Vercel domeni qo‘shiladi, `GUEST_MODE=false`, `DEV_LOGIN_KEY` o‘chiriladi

---

## 12. Tavsiyalar (Roadmap)

### P0 — Darhol (xavfsizlik)
- [ ] `JWT_SECRET`/`JWT_REFRESH_SECRET` bo‘lmasa **server ishga tushmasin** (default secret olib tashlansin)
- [ ] Production’da `GUEST_MODE=false`, `DEV_LOGIN_KEY` bo‘sh bo‘lishini tekshirish (startup warning/error)
- [ ] `demo.ts` dan shaxsiy email olib tashlash (`shuhratmadaminov509@gmail.com`)
- [ ] `162.35.181.170` IP ni env ga ko‘chirish (CSP, security.ts, next.config.ts)
- [ ] `LICENSE` fayl qo‘shish (MIT) + repo description/topics to‘ldirish

### P1 — Sifat (1–2 hafta)
- [ ] Testlar: `vitest` (backend) + `playwright` (frontend smoke) — birinchi navbatda auth, jobs, video.service
- [ ] CI: `.github/workflows/ci.yml` — `tsc --noEmit`, `eslint`, `next build`
- [ ] Katta fayllarni bo‘lish: `image/page.tsx` (993) → komponentlarga, `globals.css` (1228) → modullarga, `api.ts` (892) → fayllarga
- [ ] Docker: `backend/Dockerfile` (Node + ffmpeg + better-sqlite3) + `docker-compose.yml`
- [ ] SQLite backup: har kuni `nurauto.db` nusxasi (`storage/backups/`)

### P2 — Masshtab (1 oy)
- [ ] Rate-limit ni Redis’ga ko‘chirish (multi-instance uchun)
- [ ] YouTube API cache (research natijasi 1 soat saqlansin — kvota tejash)
- [ ] Storage ni S3/R2 ga ko‘chirish (videolar uchun)
- [ ] Jobs ni alohida worker jarayoniga ajratish (BullMQ/Redis)
- [ ] Nishalarni kengaytirish: o‘zbek tilidagi nisha qo‘shish (hozir faqat en/es horror/war/history)

### P3 — Mahsulot
- [ ] README ni kengaytirish: arxitektura diagrammasi, API jadvali, troubleshooting, skrinshotlar
- [ ] Commit tarixini tozalash (keyingi loyihalarda kichik commitlar)
- [ ] Flow extension ni Chrome Web Store ga chiqarish (hozircha faqat zip)
- [ ] Analytics: qaysi qadamda foydalanuvchi to‘xtaydi — o‘lchash

---

## 13. Baho (Scorecard)

| Mezon | Ball (10 dan) | Izoh |
|---|---|---|
| G‘oya va to‘liqlik | **9** | Tadqiqotdan yuklashgacha — kam uchraydigan to‘liqlik |
| Arxitektura | **8** | Aniq modullar, Jobs, fallback, resumable — o‘ylangan |
| Kod sifati | **7** | TypeScript strict yaxshi, lekin katta fayllar, test yo‘q |
| Xavfsizlik | **4** | Default secret, guest/dev bypass, CSP zaif — P0 tuzatish shart |
| Hujjat | **5** | Swagger + extension README yaxshi, lekin asosiy README qisqa |
| DevOps | **3** | CI yo‘q, Docker yo‘q, deploy qo‘lda |
| UI/UX | **8** | 16 sahifa, loader animatsiyalar, o‘zbekcha, progress kuzatuvi |
| Ishga tushirish | **9** | setup.sh a’lo — 1 buyruq bilan ochiladi |
| **Jami** | **6.6 / 10** | **Yaxshi prototip / MVP — production ga P0 tuzatishlardan keyin tayyor** |

**Verdikt:** Nurautoklentga — bir kunda AI yordamida yozilgan, lekin hayratlanarli darajada to‘liq MVP. G‘oya, arxitektura va ishga tushirish a’lo; xavfsizlik va testlar — asosiy zaif joylar. P0 ro‘yxati bajarilsa, kichik jamoa uchun real mahsulotga aylanishi mumkin.

---

## 14. Manbalar

- Repo: https://github.com/nurekeshureke090-cmd/Nurautoklentga
- Homepage: https://nurautoklentga.vercel.app *(tahlil vaqtida sandbox dan ochilmadi — tashqi tarmoq cheklovi)*
- Egasi: https://github.com/nurekeshureke090-cmd
- Asosiy fayllar: `README.md`, `setup.sh`, `backend/src/app.ts`, `backend/src/modules/*`, `frontend/src/app/dashboard/*`, `extension/README.md`
