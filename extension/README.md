# NurAuto Flow Bridge

NurAuto'dagi rasm promptlarini `flow.google.com`ga avtomatik yuboradi va
natijalarni NurAuto'ga qaytaradi.

## Nega kengaytma kerak?

flow.google.com'da public API yo'q — Google rasman aytgan: AI Pro/Ultra obunasi
faqat web ilovalar uchun, API so'rovlarini qoplamaydi. Bundan tashqari brauzer
xavfsizligi (same-origin policy) bir saytning JavaScript kodi boshqa saytning
formasini to'ldirishiga ruxsat bermaydi.

Chrome kengaytmasi — bu cheklovni qonuniy yo'l bilan hal qiladigan yagona usul:
kengaytmaga `flow.google.com` sahifasiga kirish huquqi beriladi, va u promptni
o'zi yozib, Generate'ni bosib, natijani oladi.

## O'rnatish

1. Bu papkani kompyuteringizga yuklab oling (zip'ni chiqaring)
2. Chrome'da `chrome://extensions` sahifasini ochish
3. Yuqori o'ng burchakda **Developer mode**ni yoqish
4. **Load unpacked** bosib, shu papkani tanlash
5. `flow.google.com`ga Google akkauntingiz bilan kirish

Shundan keyin NurAuto'ning Rasm studiyasida "Flow Bridge ulandi" yozuvi
ko'rinadi.

## Qanday ishlaydi

```
NurAuto (pyksel.com.uz)
    │  window.postMessage
    ▼
bridge.js  (content script)
    │  chrome.runtime port
    ▼
background.js  (orkestrator — batch 20→8, tab pool)
    │  chrome.tabs.sendMessage
    ▼
flow-agent.js  (flow.google.com ichida)
    │  prompt yozadi → Generate bosadi → natijani base64 qiladi
    ▼
NurAuto backend  (/image/upload, /image/upload-video)
```

### Batch mantiqi

- 20 talik rounddan boshlanadi
- Flow kredit/limit haqida xabar bersa → 8 talikka tushadi
- Yana limit bo'lsa → yarmiga (4, keyin 2)
- Har limitdan keyin 20 sekund kutadi

### Parallel ishlash

Default 3 ta Flow oynasi bir vaqtda ishlaydi. Popup orqali 1–5 oralig'ida
o'zgartirish mumkin. Ko'p oyna tezroq, lekin brauzerga og'ir.

## Sozlamalar

Kengaytma ikonkasini bosib: batch hajmi, parallel oyna soni, bitta kadr uchun
maksimal kutish vaqti.

## Selektorlar buzilsa

Flow React ilovasi va Google interfeysni o'zgartirsa kengaytma prompt maydonini
topa olmay qolishi mumkin. Bu holda `selectors.js` faylini yangilash kerak —
barcha DOM selektorlari faqat shu faylda jamlangan.

Prompt maydonini topish uchun: Flow'da F12 → prompt yozadigan joyni o'ng tugma
bilan → Inspect → elementning `placeholder`, `aria-label` yoki `role`
atributlarini `selectors.js`dagi `promptInput` ro'yxatiga qo'shish.

## Fayllar

| Fayl | Vazifasi |
|---|---|
| `manifest.json` | Kengaytma konfiguratsiyasi (Manifest V3) |
| `background.js` | Orkestrator: batch, navbat, tab pool |
| `bridge.js` | NurAuto sahifasi ↔ kengaytma ko'prigi |
| `flow-agent.js` | flow.google.com UI'sini boshqaradi |
| `selectors.js` | Barcha DOM selektorlari (buzilsa shu yer) |
| `popup.html/js` | Holat va sozlamalar oynasi |
