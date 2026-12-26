# 🎯 10 ta BEPUL Requesty.ai modeli

Requesty.ai'da **10 ta to'liq bepul model** mavjud. Ularni ketma-ket ishlatish uchun:

```bash
# Vercel Environment Variables
FREE_AI_URL=requesty
FREE_AI_KEY=rqa_your_free_tier_key_here

# 10 ta bepul model - birinchisi ishlamasa keyingisi
FREE_AI_MODELS=ling-3.1-flash,nemotron-3.5-lightning-30b-a3b,muse-glimmer-30b,ling-3.0-tiny,nemotron-3.5-content-safety,laguna-xs.2,laguna-m.1,nemotron-3-ultra-550b-a55b,leanstral-1-5,nemotron-3-nano-omni-30b-a3b-reasoning
```

## 📊 Modellar (tartib bo'yicha):

| # | Model | Context | Features | Status |
|---|-------|---------|----------|--------|
| 1 | `ling-3.1-flash` | 262K | Cache, Think | ✅ Best |
| 2 | `nemotron-3.5-lightning-30b-a3b` | 1.0M | Tools, Think | ✅ |
| 3 | `muse-glimmer-30b` | 131K | Tools, Think | ✅ |
| 4 | `ling-3.0-tiny` | 262K | Cache, Think | ✅ |
| 5 | `nemotron-3.5-content-safety` | 131K | Think | ✅ |
| 6 | `laguna-xs.2` | 33K | Think | ⚠️ Sep 21, 26 |
| 7 | `laguna-m.1` | 33K | Think | ⚠️ Sep 21, 26 |
| 8 | `nemotron-3-ultra-550b-a55b` | 1.0M | Tools, Think | ✅ |
| 9 | `leanstral-1-5` | 262K | Vision, Tools | ⚠️ Sep 29, 26 |
| 10 | `nemotron-3-nano-omni-30b-a3b-reasoning` | 131K | Tools, Think | ✅ |

## 🔄 Qanday ishlaydi?

```
1. ling-3.1-flash (eng kuchli) → xato
2. nemotron-3.5-lightning-30b-a3b → xato
3. muse-glimmer-30b → xato
4. ... → xato
10. nemotron-3-nano-omni-30b-a3b-reasoning → ✅ muvaffaqiyat!
```

## 💰 Narx: $0.00

**Barchasi 100% bepul!** Requesty Free tier:
- Kuniga 200 ta so'rov
- Hech qanday kredit karta kerak emas
- Balans to'ldirish shart emas

## ⚙️ O'rnatish:

1. **Requesty.ai hisobingizdan** Free tier API key oling
2. **Vercel Environment Variables**'ga qo'shing:
   - `FREE_AI_KEY=rqa_...`
   - `FREE_AI_MODELS=ling-3.1-flash,nemotron-3.5-lightning-30b-a3b,...`
3. **Redeploy** qiling
4. **Test qiling** - barcha modellar ketma-ket ishga tushadi

---

**Versiya:** 2.1.0 (10 Free Models)  
**Sana:** 2026-12-27
