# NurAuto Flow Bridge — Chrome

Desktop Chrome kengaytmasi NurAuto'dan Google Flow sahifasiga prompt yuboradi va topilgan rasmlarni qaytaradi. Google interfeysi o'zgarsa kengaytmani yangilash kerak bo'lishi mumkin.

## O'rnatish yoki yangilash

1. NurAuto saytidagi Chrome kengaytmasi ZIP faylini yuklab olib, kompyuterda arxivdan chiqaring.
2. `chrome://extensions` sahifasida **Developer mode** ni yoqing.
3. Eski NurAuto Flow Bridge o'rnatilgan bo'lsa, uni o'chiring. **Load unpacked** orqali yangi ochilgan papkani tanlang.
4. Flow'ga Google akkaunt bilan kiring. Flow va NurAuto sahifalarini yangilang.

## Ishlash tartibi

Rasmlar NurAuto brauzeriga kelib, IndexedDB xotirasiga saqlanadi; Vercel serveriga rasm yuklash shart emas. Xotira to'la yoki bloklangan bo'lsa ogohlantirish chiqadi — muhim rasmlarni darhol yuklab oling. Bu rasmlar boshqa qurilmaga avtomatik ko'chmaydi va sayt ma'lumotlarini tozalashda o'chishi mumkin.

Sahna rejasidan Flow'ga o'tilsa, shu loyiha va o'zgarmagan rejaning kadrlari Montaj ko'rinishiga ulanadi. Flow natijalarni qanday tartibda ko'rsatishiga qarab, eksportdan oldin ularning tartibini tekshiring. Montaj MP4 eksporti brauzerning WebCodecs imkoniyatiga bog'liq; alohida server video yig'uvchisi brauzerdagi rasmlarni ko'ra olmaydi.

Yuborish tugmasi aniq topilmasa, kengaytma tekshirilgan prompt maydonida Enter tugmasini bir marta sinaydi; ayrim Flow interfeyslarida bu qabul qilinmasligi mumkin. Davom ettirish tasdiqlanmasa ham yangi rasmlar kuzatiladi. Kengaytma yuborishni tasdiqlay olmasa qayta bosmaydi: mavjud rasmlar ro‘yxatini solishtirib, yangi natijani kutadi. Xatoda qayta generatsiya boshlashdan oldin Flow oynasida rasmlar allaqachon yaratilganini tekshirib, zarur bo'lsa saqlang. Google Flow sozlamalari va kredit xarajatlarini o'zingiz tekshiring; bepul generatsiya kafolatlanmaydi.
