# huashu-motion runtime

Bu papkadagi fayllar [alchaincyf/huashu-motion](https://github.com/alchaincyf/huashu-motion)
loyihasidan olingan (MIT License — `HUASHU-LICENSE`):

| Fayl | Manba | Vazifasi |
|---|---|---|
| `om.js` | `runtime/om.js` | Film yordamchilari: `OM.vars`, `OM.spring`, `OM.region`, `OM.cue`, `OM.random`, `OM.camera` |
| `om-engine.js` | `runtime/om-engine.js` | Sahifa tomonidagi renderer: `window.__omEngine.seek/preview`, timeline registri, media boshqaruvi |
| `om-player.js` | `runtime/om-player.js` | `<om-player>` web-komponenti (filmni saytga joylash uchun) |
| `gsap.min.js` | `templates/blank/vendor/gsap.min.js` | GSAP 3.14.2 — huashu-motion kontraktining asosi (GSAP standard license) |

NurAuto'dagi ishlatilishi:

- `src/lib/huashu/film.ts` — sahna ma'lumotidan `index.html` (GSAP timeline) generatsiyasi;
- `src/lib/huashu/renderer.ts` — `om-engine` kadrma-kadr seek → `modern-screenshot` → `mediabunny` (WebCodecs) MP4;
- `src/app/dashboard/montage` → «huashu-motion» tabi va `/dashboard/montage/studio`.

Yangilash: yuqoridagi fayllarni repo'ning `main` shoxobchasidan qayta yuklash kifoya.
