# MongoDB shaxsiy zaxira nusxasi

Ushbu bosqich avtomatik sinxronizatsiya yoki MongoDB’ga barcha backend jadvallarini ko‘chirish emas. `Sozlamalar → Ulanishlar`da foydalanuvchi xohishi bilan shifrlangan matnli nusxa yaratiladi va keyin tiklash mumkin. MongoDB’da har bir tasdiqlangan Google hisobining nusxalari ajratiladi; umumiy `guest-user` bilan bulutga yozish/o‘qish taqiqlangan. Google login va JWT secret frontend serveri bilan backendda mos ishlashi kerak.

## Sozlash (maxfiy qiymatlarni chat/Git’ga yubormang)

- MongoDB Atlas yoki mos MongoDB serveri, cheklangan `readWrite` ma’lumotlar bazasi foydalanuvchisi va amaldagi tarmoq ruxsatlari kerak. `MONGODB_URI`ni **faqat server muhitiga** qo‘ying. Atlas IP access-list masalasini deployment muhiti bilan mos tekshiring; keng ochiq tarmoq ruxsati xavfsizlik xatari.
- Vercel frontend loyihasining server environment’ida `MONGODB_URI`, ixtiyoriy `MONGODB_DB` (`nurauto` default) va mustaqil tasodifiy kuchli kamida 32 belgili `CLOUD_BACKUP_SECRET` qo‘ying. `JWT_SECRET` backend bilan bir xil kuchli qiymat bo‘lsin. Hech biri `NEXT_PUBLIC_` bo‘lmasin. Sirlarni brauzer yoki chatga yubormang.
- `CLOUD_BACKUP_SECRET` AES-256-GCM shifrlash va foydalanuvchi identifikatori uchun ishlatiladi. Uni o‘zgartirish yoki yo‘qotish eski nusxalarni ochib bo‘lmasligiga olib keladi; rotatsiya/migratsiya hozircha mavjud emas. Uni xavfsiz zaxiralang.
- Server `cloud_backups` kolleksiyasida egalik indeksini yaratadi; cheklangan DB rolida bu amal uchun yetarli ruxsat bo‘lsin. Har bir bosishda yangi nusxa yoziladi, avvalgilari almashtirilmaydi. So‘nggi 20 ta ko‘rsatiladi. Atlas tarif/saqlash hajmi va zaxiralash siyosati foydalanuvchining o‘ziga bog‘liq.

## Cheklovlar va tiklash

Nusxaga lokal ulanish kalitlari, matnli loyiha ma’lumotlari, skriptlar, style, prompt va thumbnails konseptlari kirishi mumkin; foydalanuvchi yuborishdan oldin tasdiqlaydi. Barcha nusxa serverda shifrlanadi; faqat shu hisobga ochish huquqi beriladi. Rasm/video/audio baytlari, data/blob URL, media manbalar va server muhitidagi Composio kalitlari kiritilmaydi. Restore mavjud ID’dagi lokal ish/proyektni almashtirmaydi, bo‘sh kalitlarni va mavjud bo‘lmagan ishlarni qo‘shadi; media keyin alohida qayta qo‘shilishi kerak. Bu fayl zaxirasi emas. Bulut nusxasi yo‘qolgan eski brauzer ma’lumotlarini o‘z-o‘zidan tiklamaydi.

Nusxa maksimal 1 MB; yo‘qotishning oldini olish uchun limit oshsa yuborish rad qilinadi. Ulangan xotira ishlamasa lokal ma’lumotlar almashtirilmaydi. Avtomatik backup yo‘q; har bir yuborish foydalanuvchi roziligi bilan. Mavjud keng mahalliy sozlamalarni yoki ma’lumotlar bazasidagi hujjatlarni o‘chirmaydi. Migratsiya turlari va barcha sahifalardagi maxsus tarixlar hali qamrab olinmagan.

MongoDB’ga real ulanish, Google OAuth va Vercel muhitida serverless ishlashi ishlab chiquvchi hisobi bilan sinovdan o‘tkazilmagan. Mock testlar bu xizmatlarga ulanishni isbotlamaydi.
