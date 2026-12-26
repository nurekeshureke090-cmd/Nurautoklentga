# NurAuto

AI YouTube Video Studio — g'oyadan tayyor videogacha bo'lgan to'liq quvur:
tadqiqot → tahlil → g'oyalar → skript → thumbnail → ovoz → kadrlar → montaj → yuklash.

## Struktura

```
backend/     Express 5 + TypeScript + SQLite + FFmpeg
frontend/    Next.js 15 + TypeScript + Tailwind
extension/   Chrome kengaytmasi — flow.google.com avtomatlashtirish
```

## Ishga tushirish

```bash
cd backend && npm install && cp .env.example .env
```

`.env`ni to'ldiring (Google OAuth, JWT, Gemini kaliti), keyin:

```bash
npm run dev
```

```bash
cd frontend && npm install && cp .env.example .env.local && npm run dev
```

FFmpeg tizimda o'rnatilgan bo'lishi kerak:

```bash
sudo apt install ffmpeg
```

## Rasm va video generatsiyasi

Kadrlarni yaratishning ikki usuli bor.

**Google Flow** (asosiy) — `flow.google.com`da, foydalanuvchining o'z krediti bilan.
Flow'da public API yo'q, shuning uchun `extension/` papkasidagi Chrome kengaytmasi
ishlatiladi: u promptni Flow oynasiga yozadi, Generate bosadi va natijani
NurAuto'ga qaytaradi. Promptlar 20 talik batchda yuboriladi; kredit limiti
tugasa avtomatik 8 talikka, keyin yarmiga tushadi. Birinchi 3 kadr Veo bilan
video qilib yaratilishi mumkin.

O'rnatish yo'riqnomasi: [`extension/README.md`](extension/README.md)

**Server Gemini** (zaxira) — server API kaliti bilan, faqat rasm.

## Video montaj

FFmpeg quvuri: 10 xil kinematografik kamera harakati (zoom, pan, orbit, breathe),
cubic easing, segmentlar orasida crossfade, kino rang gradatsiyasi, CRF 19.
Veo video kliplari rasmlar bilan aralash birlashtiriladi.

## Maxfiy ma'lumotlar

`.env` fayllari commit qilinmaydi. Kalitlarni hech qachon repoga qo'ymang —
`.env.example`da faqat o'zgaruvchi nomlari turadi.


## Tarixiy hujjatli film montaji

Montaj sahifasida ixtiyoriy **History Documentary** rejimi mavjud. U Remotion timeline'ida:
- bob boshlanishida animatsiyali title card;
- matn sanalariga mos serif lower-third;
- promptda xarita aniq ko'rsatilgan kadrlarga sxematik animatsiyali yo'nalish;
- portret/fotografiya kadrlarga Polaroid uslubidagi arxiv kartasi;
- mavjud Ken Burns, dissolve, film grain, vignette va eski kino teksturasini birlashtiradi.

Bu rejim oddiy montaj va 2D animatsiya uslublarini o'zgartirmaydi. Xarita koordinatalari storyboard'da aniq berilmaganda **sxematik** deb belgilanadi; zamonaviy davlat chegaralari tarixiy chegara sifatida ko'rsatilmaydi.

Montaj implementatsiyasi Remotion'ning rasmiy Agent Skills yo'riqnomalariga tayangan: https://github.com/remotion-dev/skills. NurAuto uchun loyiha ko'nikmasi: .agents/skills/nurauto-history-documentary/SKILL.md.
