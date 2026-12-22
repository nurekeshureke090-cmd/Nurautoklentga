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

## Rasm Flow’da ko‘rinib, saytga kelmasa

Flow oynasini yopmasdan mavjud rasmni kompyuterga saqlang. Yagona ish joyida «Rasm yuklash» orqali shu rasmni qo‘shing — avvalgi ssenariy va ovoz o‘zgarmaydi. Noaniq yoki uzilgan so‘rov avtomatik qayta yuborilmaydi.

Chrome 1.4.4 ko‘rinayotgan ayni rasmni qo‘shimcha usullar bilan o‘qishga harakat qiladi: sahifa orqali, ruxsat berilgan Google manzillari uchun kengaytma orqali. URL yo‘naltirilsa, format noma’lum bo‘lsa, rasm o‘chgan yoki ruxsat bo‘lmasa bu ham ishlamasligi mumkin. Mavjud rasmni saqlab olgandan keyin kengaytmani yangilang va ikki sahifani qayta oching. Hech qachon mavjud ishni qayta generatsiya qilish deb hisoblamang.


## Mavjud rasmni yuklab olmasdan saytga qaytarish

Chrome kengaytmasi 1.4.5 va bitta ochiq Flow oynasi kerak. Miniatyura bo‘limida «Flow’dan mavjud rasmlarni olish» tugmasi faqat ko‘rinayotgan so‘nggi rasmlarni o‘qiydi; yangi so‘rov va generatsiya yubormaydi. Eski uzilgan so‘rovga qaysi rasm tegishli ekanini ishonchli aniqlab bo‘lmagani uchun, rasmlarni ko‘rib o‘zingiz tasdiqlang. Ayrim rasm manzillari yoki formati o‘qilmasligi mumkin; bunday holda mavjud rasmni Flow’da saqlash zaxira usuli bo‘lib qoladi.

## 1.5.0: oxirgi partiya saytga kelmasligi tuzatildi

- Kutish vaqti faqat Flow hech narsa qilmayotganda hisoblanadi (kamida 5 daqiqa). Ilgari sekin modelda oxirgi partiya tayyor bo‘lguncha 180 s tugab, ish to‘xtardi.
- Flow to‘xtaganda kengaytma suhbat panelidagi «Показать все» ni ochadi va galereyani aylantirib, ko‘rinmay qolgan rasmlarni ham oladi. Faqat ko‘rish tugmalari bosiladi; yangi so‘rov yuborilmaydi.
- Bir rasm ikki joyda (galereya va suhbat) ko‘rinsa, ikki marta sanalmaydi.
- Ish baribir uzilsa, Studio’dagi «Flow’dan qolgan N ta rasmni olish» tugmasi ochiq Flow oynasidan qolganlarini yangi so‘rovsiz oladi.

## 1.6.0: «Flow rasmni o‘qib bo‘lmadi» tuzatildi

- Flow rasm manzili ko‘pincha boshqa manzilga (imzolangan `storage.googleapis.com`) yo‘naltiradi. Oldingi versiyalar yo‘naltirishni rad etardi va rasm Flow’da tayyor bo‘lsa ham saytga kelmasdi. Endi yo‘naltirish faqat ruxsat etilgan Google xostlariga bajariladi.
- Rasm o‘qishning uchinchi usuli: CORS bilan qayta yuklab canvas orqali o‘qish.
- Bitta rasmli ish (miniatyura): galereyadagi nusxa o‘qilmasa, suhbat panelidagi nusxasi sinab ko‘riladi.
- «Flow’dan mavjud rasmlarni olish» endi suhbat panelini va galereyani to‘liq ko‘radi, bir xil rasmni ikki marta ko‘rsatmaydi.
- Sayt 1.6.0 dan eski Chrome kengaytmasi bilan Flow ishini boshlamaydi va yangilashni so‘raydi.

## 1.6.2: Flow’ning namunaviy rasmi saqlanib qolmaydi

- Flow sahifasidagi banner/namunaviy rasmlar (masalan, kigiz klaviatura) yangi natija deb olinardi. Endi faqat yuklangan, eni ≥ 320 px, nisbati ~16:9 bo‘lgan, statik bo‘lmagan rasmlar olinadi; o‘qilgan rasm baytlari ham qayta tekshiriladi.
- Sayt 1.6.2 dan eski Chrome kengaytmasi bilan Flow ishini boshlamaydi.

## 1.6.3: Flow xatosida to‘g‘ri qayta urinish, sahifa o‘z-o‘zidan aylanmaydi

- Flow chatda «Что-то пошло не так. Повторите попытку.» chiqsa, kengaytma buni taniydi: 30 s, 60 s, 90 s kutadi va qolgan rasmlarni raqami va prompti bilan (8 tadan) qayta so‘raydi. Bo‘sh «continue/next» yuborilmaydi. Kutish paytida Flow o‘zi tiklansa, qayta yubormaydi.
- Ketma-ket 4-xatodan keyin to‘xtaydi va saytda aniq xato ko‘rsatadi (nechta rasm olingani bilan).
- Galereyani aylantirib qarash endi kamdan-kam (eng ko‘pi 90 s da bir, faqat yangi rasm ko‘rinmaganda). Siz sahifani aylantirayotgan/bosayotgan bo‘lsangiz (oxirgi 10 s), kengaytma aylantirmaydi va joyingizni o‘zgartirmaydi.
- Sayt 1.6.3 dan eski Chrome kengaytmasi bilan Flow ishini boshlamaydi.

## 1.7.0: Rasmlar raqami bo‘yicha o‘z kadriga tushadi

- Flow har rasm oldidan yozadigan `#NN` raqami o‘qiladi va rasm aynan shu kadrga beriladi. Flow rasmlarni qanday tartibda ko‘rsatmasin (galereya yangidan eskiga), ketma-ketlik buzilmaydi. Raqamsiz rasm birinchi bo‘sh kadrga tushadi.
- Bir rasmning galereya va suhbatdagi turli o‘lchamli nusxalari ko‘rinishi bo‘yicha (dHash) tanib olinadi va ikkinchi kadrga tushmaydi.
- «Flow’dan qolgan rasmlarni olish» ham raqamni hisobga oladi.
- Xatodan keyingi qayta so‘rov aynan yetishmayotgan raqamlarni sanaydi.

## 1.8.0: Google AI Studio ovozi (API kalitsiz)

- Sayt ovoz so‘raganda kengaytma `aistudio.google.com/generate-speech` ni ochadi (Flow kabi), uslub (style instructions) va matnni yozadi, ovozni (Puck, Charon, Kore…) tanlaydi, «Run» bosadi va tayyor audioni saytga qaytaradi. Gemini API kaliti kerak emas: Chrome’dagi Google hisobingiz va AI Studio bepul limiti ishlatiladi.
- Oldin AI Studio’ga Google hisobingiz bilan bir marta kiring.
- Limit xatosida 60/120/180 s kutib qayta urinadi; AI Studio sahifasi o‘zgarib element topilmasa, xatoda sahifadagi maydon va tugmalar ro‘yxati ko‘rsatiladi (shuni yuboring — tuzatamiz).
- Ovoz faqat nurautoklentga.vercel.app (va localhost) dan so‘ralishi mumkin.

## 1.9.0: Pavo AI bepul video (fonda, ko‘rinmas)

- Sayt Veo intro uchun «Bepul yaratish (Pavo AI, fonda)» ni bosganda kengaytma `app.pavo-ai.work` ni **minimallashgan oynada** ochadi (hech qachon faol tab sifatida ko‘rsatilmaydi), promptni yozadi, «Generate» bosadi va tayyor videoni saytga qaytaradi.
- Pavo AI’ga oldin bir marta o‘z hisobingiz bilan kiring. Kirish kerak bo‘lsa, faqat o‘sha paytda oyna ochiladi; kirgach «Bepul yaratish» ni qayta bosing.
- Har bir klip uchun 3 martagacha urinadi (sahifani yangilab, limit xatosida 60/120 s kutib). Hammasi bajarilgach oyna yopiladi.
- Pavo yarata olmagan klip uchun sayt Flow Veo zaxirasini taklif qiladi (Flow har safar ruxsat so‘raydi).
- Pavo sahifasi o‘zgarsa, element topilmagan xatoda sahifadagi maydon va tugmalar ro‘yxati ko‘rsatiladi.

## 1.13.0: 2D hujjatli film uchun alohida fon oynalari

- Yangi 2D sinov bo‘limida AI Studio ovozi uchun alohida minimallashgan oyna yaratiladi; mavjud AI Studio tablari yo‘naltirilmaydi yoki faollashtirilmaydi. Ovoz qismlari saytga kelganda shu brauzerda saqlanadi.
- Pavo hook uchun ham alohida oyna ochiladi va so‘rov bir marta yuboriladi. Natijani yo‘qotmaslik uchun bu sinov oynalari avtomatik yopilmaydi. Avvalgi Pavo va AI Studio ish usullari o‘zgarmaydi.
- Minimallashgan Google/Pavo oynalari haqiqiy hisob va sayt holatiga bog‘liq; kirish yoki sahifa faolligi talab etilishi mumkin. Qayta urinishdan oldin oynadagi natijani tekshiring.

## 1.14.0: AI Studio yangi ovoz oynasi

Kengaytma yangi «Create new dialog» oynasini ochishga urinadi va matnni to‘ldirgandan keyin Run faollashishini kutadi. Uslub uchun alohida matn maydoni topilmasa, uslub tashlab ketiladi — hech qachon o‘qiladigan matnga qo‘shilmaydi. Tanlangan ovoz topilmasa, boshqa ovoz bilan yashirincha davom etmaydi. Bu yangi interfeys haqiqiy Google AI Studio’da alohida sinovdan o‘tishi kerak. Oldin yaratilgan ovozlar avtomatik tuzatilmaydi; Studio’da ssenariydan yangi ovoz ishi ochib, ularni qayta yaratish mumkin.

## 1.15.0: Bodi ovozi

Studio ovoz ro‘yxatida Bodi mavjud. Kengaytma yangi Speaker settings oynasidagi “Current voice” qiymatini tekshiradi; tasdiqlay olmasa, boshqa ovoz bilan davom etmaydi. Kerak bo‘lsa AI Studio’da Bodi’ni qo‘lda tanlang. Google interfeysi o‘zgarishi mumkin: haqiqiy hisobda ishlashi alohida tekshirilishi kerak. Avval saqlangan ovozlar o‘zgarmaydi.


## 1.16.0: Bodi tashxisi

Bodi tasdiqlanmasa, tekshiruv kodi qaysi bosqichda to‘xtaganini ko‘rsatadi. Kod faqat bosqich nomi: matn, ovoz, hisob yoki sahifa ma’lumotlari kiritilmaydi. Tasdiqlanmagan ovoz bilan yozish boshlanmaydi.

## 1.17.0: Bodi panelini yopish

Speaker settings yopish tugmasi panel sarlavhasi atrofidagi yaqin konteynerlarda ham qidiriladi; tugma ishlamasa Escape sinab ko'riladi. Bodi joriy ovoz sifatida va panel yopilganligi tasdiqlanmasa ovoz generatsiyasi boshlanmaydi. Google AI Studio'ning real interfeysi o'zgarishi mumkin.
