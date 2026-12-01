# NurAuto — BITTA doimiy havola (Google o'chirilgan)

## 👉 BITTA HAVOLA:

**https://nurautoklentga.vercel.app**

**Google orqali kirish O'CHIRILDI** — endi demo rejimda ishlaydi:
- Login sahifasi avtomatik dashboard'ga o'tadi (Google tugmasi ko'rinmaydi)
- Backend (pyksel.com.uz) ga murojaat qilinmaydi — shuning uchun SSL xatosi (526) chiqmaydi
- Demo foydalanuvchi: Shuhrat Madaminov, kanal: Qorong'u Hikoyalar (128K obunachi)
- Barcha sahifalar mock ma'lumot bilan ishlaydi (UI'ni to'liq tekshirish mumkin)

### Sahifalar
- Bosh sahifa: https://nurautoklentga.vercel.app/
- Dashboard: https://nurautoklentga.vercel.app/dashboard (avtomatik ochiladi)
- Login: https://nurautoklentga.vercel.app/login (avtomatik dashboard'ga yo'naltiradi)

### Nima o'zgardi?
- Vercel env: `NEXT_PUBLIC_DEMO=1` qo'shildi va qayta deploy qilindi (dpl_EisJE92dqih94BRdUBkgocme31oB, READY)
- Google OAuth va pyksel.com.uz backend endi ishlatilmaydi

### Google'ni qaytarish uchun
Backend (pyksel.com.uz) tuzatilib, SSL (526) hal qilingach:
1. Vercel → Project → Settings → Environment Variables → `NEXT_PUBLIC_DEMO` ni o'chiring
2. Redeploy qiling
Shunda Google kirish yana yoqiladi.

### Sandbox test (vaqtincha)
Sandbox'da ham Google o'chiq (GUEST_MODE=true), lekin e2b.app havolasi o'chib ketishi mumkin.
Doimiy foydalanish uchun yuqoridagi Vercel havolasini ishlating.
