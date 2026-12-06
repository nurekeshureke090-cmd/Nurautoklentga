# YouTube Marketing Skills — NurAuto uchun nusxa

Manba: https://github.com/adityaarsharma/youtube-marketing-skills
Versiya: `e9136cb39379a82801ee5ae542ff53a1d1109bd2` (MIT; mualliflik va litsenziya: LICENSE).

MCP server va skill hujjatlari shu katalogga alohida joylashtirilgan. `package-lock.json` xavfsizlik tuzatishlari uchun upstream'dan yangilangan. Kutubxonalar `npm ci --ignore-scripts` bilan qayta tiklanadi (node_modules Git'da saqlanmaydi). `tools/list` lokal, kanalsiz tekshirilgan.

**MCP server NurAuto veb-ilovasiga ulanmagan yoki internetga ochilmagan.** Standart server fayllar bilan ishlaydi, Google OAuth talab qiladi va video sarlavhasi/o‘zgartirishlar, izoh hamda upload kabi yozish imkoniyatlarini ham taqdim etadi. Uning mustaqil `auth.js` oqimi keng ruxsatlar so‘raydi va xavfsizlik tekshiruvi hamda foydalanuvchining aniq roziligisiz production yoki foydalanuvchi kanalida ishga tushirilmasligi kerak. Kalitlar va tokenlar hech qachon Git yoki chatga kiritilmaydi; credentials.json va tokens.json bu katalogda ignore qilingan. Dependencies'da auditdan keyin ham moderate darajadagi ogohlantirishlar mavjud; auditdan o‘tganlik dasturni xavfsiz deb tasdiqlamaydi.

NurAuto studiyasidagi mavjud AI ssenariy va g‘oya promptlari shu loyihadagi hook, promise va struktura g‘oyalariga moslashtirilgan. Bu alohida AI modeli emas: tanlangan matn AI mavjud bo‘lishi kerak. Loyiha tutorial/WordPress misollari va da’vo qilingan benchmarklari avtomatik tatbiq etilmaydi. Studiyadagi «Kanalim asosida g‘oyalar» mavjud NurAuto YouTube ulanishidan oxirgi ochiq videolarni o‘qib, tasdiqdan keyin tanlangan AI bilan tahlil qiladi; bu MCP serverini ulash emas. Maxfiy analytics, WordPress, slash buyruqlar va boshqa MCP funksiyalari yoqilmagan. Mavjud YouTube Studio, loyiha va rasmlar o‘zgartirilmagan.
