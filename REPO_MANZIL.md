# Qaysi repo nima? (muhim)

## Ikki repo bor

| Repo | Nima uchun | Holat |
| --- | --- | --- |
| `nurekeshureke090-cmd/Yutupchi` | Bizning ishlar shu yerda (Next.js UI + Express API, 213 fayl) | sayt **bu repo'dan qurilmaydi** |
| `nurekeshureke090-cmd/Nurautoklentga` | Vercel shu repo'ga bog'langan, `main` branch | **sayt shu repo'dan quriladi** |

Vercel loyihasi: `nurautoklentga` (`prj_3ksPAM7U742iflMdE2w8gztDd61k`),
`rootDirectory=frontend`, production branch `main`.

## Muammo

Men deploy qilgan har bir versiya `Yutupchi` repo commit'idan majburan quriladi,
lekin loyihaning rasmiy repo manzili `Nurautoklentga`. Kimdir `Nurautoklentga` ga
push qilsa yoki Vercel'da "Redeploy" bosilsa — bizning kod ustidan yoziladi.

## Birlashtirish holati

Birlashtirilgan commit tayyor: `patches/nurautoklentga-mirror.patch`
(103 fayl, +20671/−1491). Ichida:

- Qo'shildi: Loyihalar / scene plan / montaj (Remotion) / voices / insights,
  AI kalitlar hovuzi, `FREE_AI_URL` presetlari, Pollinations zaxirasi,
  YouTube transcript tahlili, wizard script, settings moduli, hujjatlar.
- Saqlab qolindi: `video.service.ts` xfade tuzatishi (audio uzluksiz),
  `audio.service.ts` chunk 2000 + retry 3, extension o'zgarishlari.
- Sinov: backend `tsc`+build OK, frontend build OK.

**Push qilish uchun GitHub ruxsati kerak** — `Nurautoklentga` repo'siga yozish
403 qaytardi (`Resource not accessible by integration`). Arena'da GitHub'ni
qayta ulash kerak (repo ruxsati bilan), keyin patch qo'llanadi.

## Patch'ni qanday qo'llash (ruxsat bergandan keyin)

```bash
git clone https://github.com/nurekeshureke090-cmd/Nurautoklentga.git
cd Nurautoklentga
git am /path/to/patches/nurautoklentga-mirror.patch
git push origin main
```

Vercel keyin avtomatik deploy qiladi (yoki `vercel --prod`).
