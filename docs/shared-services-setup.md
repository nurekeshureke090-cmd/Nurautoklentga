# Umumiy xizmatlarni MongoDB bilan sozlash (tayyorlanayotgan MCP qidiruvi)

Bu hujjat ishlayotgan xizmatlarning barchasi sozlanganini anglatmaydi. Kalitlar egasi tomonidan server muhitiga kiritiladi; ularni GitHub, brauzer yoki chatga yubormang. Mavjud lokal ishlar va ixtiyoriy MongoDB backup o‘zgartirilmaydi.

## Ochiq YouTube MCP qidiruvi

Google Cloud loyihasida YouTube Data API v3 ni yoqing va API kalitini faqat shu API uchun cheklang. Frontend server muhitiga quyidagilarni kiriting (Production/Preview alohida):

- `SHARED_YOUTUBE_API_KEY` — faqat serverda; bu backenddagi `YOUTUBE_API_KEY` bilan alohida.
- `JWT_SECRET` — backendning access token imzolash siri bilan aynan bir xil, kamida 32 tasodifiy belgi. Boshqa JWT sirlarini o‘zgartirmang.
- `MONGODB_URI` va ixtiyoriy `MONGODB_DB` — avvalgi cloud backup bilan bir xil server sozlamalari. Kvota uchun alohida `youtube_quota` kolleksiyasi va TTL indeksi ishlatiladi; mavjud backup kolleksiyasi o‘zgartirilmaydi. MongoDB ishlamasa qidiruv xavfsizlik uchun to‘xtaydi. Upstash kerak emas.

Har bir shaxsiy foydalanuvchi uchun UTC kuni bo‘yicha 1500, butun sayt uchun 8000 birlikgacha konservativ rezerv qo‘yiladi. Nisha qidiruvi 250, kanallar tadqiqoti 1250, mavzu qidiruvi 110 birlik rezerv qiladi; xato bo‘lsa qaytarilmaydi. Bu Google hisoblagichi emas, boshqa API yo‘llarini cheklamaydi; Google Cloud'ning o‘z kvota/ogohlantirishlarini ham sozlash zarur. Google kvota kunining vaqt zonasi boshqacha bo‘lishi mumkin. Cheklovlar koddagi joriy MCP so‘rovlar soniga bog‘liq: qidiruvlar ko‘paytirilsa rezervlar ham ko‘paytirilishi kerak.

Bu yo‘l faqat ommaviy qidiruv, shaxsiy kanal/retention ma’lumotlari uchun emas. Mehmon tokeni qabul qilinmaydi; shaxsiy sayt logini talab qilinadi. MongoDB login kodi `MONGO_AUTH_ENABLED=true` bilan alohida yoqiladi; bu mavjud SQLite hisoblarini MongoDBga ko‘chirmaydi. MongoDB foydalanuvchi va sessiyalari alohida kolleksiyalarda, refresh tokenlar faqat hash sifatida, ko‘pi bilan 30 kun saqlanadi. Haqiqiy login va MongoDB ulanishi hali sinovdan o‘tmagan. Login va MongoDB real muhitda alohida sinovdan o‘tkazilmaguncha hamma mijozlar uchun tayyor deb hisoblamang. `SHARED_YOUTUBE_API_KEY` boshqa Insights yoki Radar yo‘llariga avtomatik tatbiq qilinmaydi. Ularni alohida quota va xavfsizlik nazoratisiz umumiy kalitga o'tkazmang.

## Google OAuth va boshqa APIlar

Brauzerdagi YouTube OAuth uchun `NEXT_PUBLIC_GOOGLE_CLIENT_ID` build vaqtida kiritilishi mumkin: client ID sir emas. Google Cloud'da aynan sayt originini va `/dashboard/youtube` redirect URI ni moslang. Har bir foydalanuvchi o‘z kanaliga ruxsat beradi; umumiy kalit bu ruxsat o‘rnini bosmaydi. Sayt loginining backend `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL` sozlamalari alohida; to‘g‘ri callback va consent ekranini Google Cloud'da tekshiring. Server OAuth secretini `NEXT_PUBLIC_` orqali chiqarmang.

AI backend mavjud `GEMINI_API_KEY` va `GROQ_API_KEY` kabi server environment qiymatlarini qo‘llashi mumkin; qaysi oqim ishlashi va xarajat/kvota alohida tekshirilishi kerak. Composio ixtiyoriy va o‘z server konfiguratsiyasini hamda har bir foydalanuvchining alohida roziligini talab qiladi. Tashqi xizmatlardagi haqiqiy credentials yoki ishlash holati ushbu koddan tasdiqlanmagan.

## MongoDB Google sayt logini: ishga tushirishdan oldin

`MONGO_AUTH_ENABLED=true` o‘rnatilganda sayt autentifikatsiyasi MongoDB kolleksiyalaridan foydalanadi; SQLite login hisoblari avtomatik migratsiya qilinmaydi. `MONGODB_URI`, kuchli `JWT_SECRET` (kamida 32 belgi), `GOOGLE_CLIENT_ID`, server-only `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`, `FRONTEND_URL` kerak. Frontend va backend bitta Vercel loyihasida bo‘lsa, ular bir xil environmentni oladi. Mavjud `JWT_SECRET` yoki `CLOUD_BACKUP_SECRET`ni tasodifiy almashtirish mavjud sessiya/backupga zarar yetkazishi mumkin.

Google Web OAuth client uchun production origin `https://nurautoklentga.vercel.app` va redirect `https://nurautoklentga.vercel.app/backend/auth/google/callback` ruxsat etilishi kerak. Brauzerning YouTube ulanishi uchun redirect `/dashboard/youtube` ham alohida ruxsat etiladi. `GOOGLE_CALLBACK_URL` to‘liq backend callback, `FRONTEND_URL` esa sayt originidir. Google consent ekranida Testing holatida faqat qo‘shilgan test foydalanuvchilar kira olishi mumkin. `GUEST_MODE=true` saqlansa mehmon foydalanishi davom etadi; yon paneldagi tugma orqali Google login boshlanadi.

MongoDB Atlas network access va database user huquqlari, Google OAuth, callback/cookie, yangi login, har bir foydalanuvchi izolyatsiyasi va backup jonli muhitda tekshirilmagan. Ishlar brauzerda ham saqlanadi va bir brauzerdagi lokal ishlar hisoblar o‘rtasida avtomatik izolyatsiyalanmaydi. MongoDB backup faqat qo‘lda va matn/sozlamalar uchun; media va to‘liq avtomatik sinxronlash emas.
