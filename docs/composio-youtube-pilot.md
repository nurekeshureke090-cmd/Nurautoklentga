# Composio YouTube sinovi

Bu ixtiyoriy yo‘l mavjud YouTube marketing MCP tahlilini almashtirmaydi. Nisha tahlilida **Composio (sinov)** tanlanganda faqat YouTube Data API qidiruvi va ommaviy kanal/video ma’lumotlari Composio Proxy Execute orqali olinadi; o‘sha MCP va ekrandagi bosqichma-bosqich natijalar ishlatiladi. Alohida retention bo‘limida faqat ulangan kanalga tegishli videoning YouTube Analytics ma’lumoti, kerakli qo‘shimcha ruxsat bilan olinadi. Composio agentga bu ilovada umumiy 1000+ servis yoki o‘zboshimchalik bilan proxy vositasini bermaydi.

## Server sozlash

1. Google Cloud va Composio’da YouTube uchun **alohida** OAuth auth config yarating. Google consent oynasida va Composio auth config’da ikkala `https://www.googleapis.com/auth/youtube.readonly` va `https://www.googleapis.com/auth/yt-analytics.readonly` bo‘lsin (retention uchun ikkalasi zarur); Google Cloud loyihasida YouTube Data API v3 va YouTube Analytics API yoqilgan bo‘lsin; Foydalanuvchi tanlagan 7 ta YouTube scope ham qabul qilinadi; `youtube`, `youtube.upload`, `youtube.force-ssl` kabi ruxsatlar Composio/Google hisobiga yozish imkonini berishi mumkin. Faqat tahlil uchun keng ruxsatlar shart emas va ilovaning ushbu yo‘li hozircha faqat o‘qiydi. Google test-user / verification talablarini va Composio tariflarini o‘zingiz tekshiring.
2. Server muhitiga `COMPOSIO_API_KEY`, `COMPOSIO_YOUTUBE_AUTH_CONFIG_ID` (`ac_…`) va backend bilan bir xil, uzunligi kamida 32 belgi bo‘lgan `JWT_SECRET` qo‘ying. Bularni brauzerga, Git’ga yoki chatga yubormang. Composio scoped project key uchun session management, auth config read va session proxy uchun zarur eng kam huquqlarni bering. SDK Node.js 22.22.3 yoki yangiroq versiyani talab qiladi.
3. Auth config API javobida scope’lar ko‘rinishi kerak; yashirilgan yoki YouTube uchun belgilangan ro‘yxatdan tashqari noma’lum scope bo‘lsa sinov ulanishni rad etadi. Ulashdan oldin sayt tekshirilgan ruxsatlar ro‘yxatini ko‘rsatib, alohida rozilik oladi; Google oynasini ham tekshiring. Config’ni o‘zgartirish oldingi OAuth ulanish ruxsatlarini o‘zi qisqartirmaydi.
4. Saytga shaxsiy Google hisobi bilan kiring. Umumiy mehmon hisobi bilan ulanish taqiqlangan. Nisha tahlilida Composio’ni tanlang, ulashni bosing, ochilgan havolada ruxsatni tekshiring, so‘ng sahifada holatni qayta tekshiring. Sayt JWT sirini almashtirish Composio foydalanuvchisi identifikatorini ham o‘zgartiradi va qayta ulashni talab qiladi.

## Cheklovlar

- Keng OAuth ruxsati Composio va Google tomonidan boshqariladigan token uchun ham amal qiladi: saytning GET cheklovi Composio hisobidagi boshqa vositalarni cheklamaydi. Composio so‘rovlar va natijalarni qayta ishlaydi; foydalanuvchi ulash va har bir qidiruv/tahlil oldidan rozilik beradi. API va AI limitlari yoki to‘lovlari bo‘lishi mumkin.
- Proxy ilova ichida faqat `GET` va YouTube Data API `search`, `videos`, `channels` va YouTube Analytics API `/v2/reports` endpointlari bilan chegaralangan. U Google tokenini brauzerga yoki modelga chiqarmaydi. Boshqa foydalanuvchining account ID’sini brauzerdan qabul qilmaydi.
- YouTube qidiruvi cheklangan namuna; ko‘rishlar jami hisob bo‘lib, haqiqiy trend yoki kelajakdagi natija kafolati emas.
- Google va Composio servislaridagi haqiqiy OAuth, auth-config scope javobi, proxy domain/qoidalari va kvotalar integratsiya hisobida sinovdan o‘tkazilishi kerak. Mock testlar ularni tasdiqlamaydi. Composio ulanishi o‘chgan yoki sozlanmagan bo‘lsa mavjud Google yo‘li o‘zgarmaydi.

## O‘z video retentioni

`/dashboard/analysis` sahifasida Google yoki Composio tanlanadi; video ID/havolasi beriladi (ixtiyoriy ochiq videolar ro‘yxati ham bor). Server Analytics so‘rashdan oldin kanal egaligini tekshiradi. Yopiq raqib ma’lumoti olinmaydi. So‘rov va AI har biri uchun alohida tasdiq kerak. Analytics hisoboti mavjud bo‘lmasligi, kechikishi yoki scope/API ruxsati rad etilishi mumkin.

Grafik YouTube `audienceWatchRatio` ko‘rsatkichini ko‘rsatadi; qayta ko‘rish tufayli qiymat 100% dan ortishi mumkin. Qizil intervallar — evristik nisbiy pasayish, foiz punktidagi farq ketgan odamlar soni emas. SRT/WebVTT transkriptni foydalanuvchi ixtiyoriy o‘zi joylaydi va brauzerda moslanadi; avtomatik yuklanmaydi. AI tugmasi faqat tasdiqdan keyin video nomi, pasayish oralig‘i, farq va tegishli transkript parchalarini tashqi Pollinations xizmatiga yuboradi; xulosa sababni isbotlamaydigan taxmindir.

Agar Google consent ruxsatlari o‘zgartirilsa, avvalgi Composio ulanishi yangi scope’larni avtomatik olmaydi; foydalanuvchi Google va Composio’da eski ruxsatni uzib, yangi auth config bilan qayta ulashi kerak. Haqiqiy Analytics domainining Composio proxy orqali ishlashi hali tekshirilmagan; provayder domen cheklovi yoki scope redaction sabab rad etsa, Google yo‘li alohida ishlatiladi va tekshiruv chetlab o‘tilmaydi.

Keng scope mavjudligi bu saytda upload, tahrirlash, komment yoki partner vositalarini yoqmaydi. Bular alohida ishlab chiqish va har bir amal oldidan tegishli rozilik talab qiladi.
