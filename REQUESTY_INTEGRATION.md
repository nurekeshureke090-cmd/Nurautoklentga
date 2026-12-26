# Requesty.ai Integratsiyasi

## Nima?

**Requesty.ai** — ko'p provayderli AI gateway, bitta API orqali 100+ modelga kirish imkonini beradi:
- OpenAI (GPT-4, GPT-4o, GPT-5)
- Anthropic (Claude)
- Google (Gemini)
- DeepSeek
- Mistral
- Meta (Llama)

## Nima uchun kerak?

1. **Avtomatik failover** — bir provider ishlamasa, avtomatik boshqasiga o'tadi
2. **Kvota muammolarini hal qiladi** — 429 xatolarini kamaytiradi
3. **Prompt caching** — narxni 90% gacha kamaytiradi
4. **Yagona API** — barcha provayderlar uchun bir xil kod

## Qanday o'rnatish?

### 1. Requesty.ai hisobi yarating
- [requesty.ai](https://requesty.ai) ga o'ting
- Ro'yxatdan o'ting (email/Google)
- API kalitni oling: Dashboard → API Keys

### 2. Backend konfiguratsiyasi

#### Variant 1: Bitta model (oddiy)

`backend/.env` fayliga qo'shing:

```bash
# Requesty preset (oddiy variant)
FREE_AI_URL=requesty
FREE_AI_KEY=rqa_...  # sizning kalitingiz
FREE_AI_MODEL=openai/gpt-4o-mini  # yoki boshqa model
```

#### Variant 2: Ko'p modellar (avtomatik fallback) ⭐ Tavsiya

Agar birinchi model xato bersa, avtomatik ikkinchisiga o'tadi:

```bash
FREE_AI_URL=requesty
FREE_AI_KEY=rqa_...
FREE_AI_MODELS=openai/gpt-4o-mini,anthropic/claude-haiku-5-5,deepseek/deepseek-chat
```

Bu yerda:
1. Avval `openai/gpt-4o-mini` ishlatiladi (tez va arzon)
2. Agar xato bersa → `anthropic/claude-haiku-5-5` (sifatli)
3. Agar u ham ishlamasa → `deepseek/deepseek-chat` (eng arzon)

**Muhim:** `FREE_AI_MODELS` ishlatilsa, `FREE_AI_MODEL` e'tiborga olinmaydi.

Yoki to'liq URL bilan:

```bash
FREE_AI_URL=https://router.requesty.ai/v1
FREE_AI_KEY=rqa_...
FREE_AI_MODEL=deepseek/deepseek-chat  # eng arzon variant
```

### 3. Modellarni tanlash

Requesty ko'plab modellarni qo'llab-quvvatlaydi:

**Arzon va tez:**
- `deepseek/deepseek-chat` — $0.14/$0.28 per 1M tokens
- `openai/gpt-4o-mini` — $0.15/$0.60 per 1M tokens
- `google/gemini-2.0-flash` — $0.10/$0.40 per 1M tokens

**Sifatli:**
- `openai/gpt-4-turbo` — $10/$30 per 1M tokens
- `anthropic/claude-sonnet-4` — $3/$15 per 1M tokens
- `google/gemini-2.5-pro` — $1.25/$5 per 1M tokens

**Bepul trial:**
Requesty yangi foydalanuvchilarga $5-10 bepul kredit beradi.

## Qanday ishlaydi?

Backend AI qadamlari quyidagi ketma-ketlikda sinab ko'radi:

1. **Gemini** (agar `GEMINI_API_KEY` sozlangan bo'lsa)
2. **Groq** (agar `GROQ_API_KEY` sozlangan bo'lsa)
3. **FREE_AI_URL** (Requesty yoki boshqa OpenAI-compatible provider)
4. **Pollinations** (oxirgi zaxira, kalit kerak emas)

Agar Gemini 429 (kvota tugagan) qaytarsa, avtomatik ravishda Requesty ishga tushadi.

## Test qilish

```bash
# Backend development serverni ishga tushiring
cd backend
npm run dev
```

Frontend orqali video yaratishni boshlang. Agar Gemini ishlamasa, logda ko'rasiz:

```
Gemini ishlamadi — FREE_AI_URL zaxirasiga o'tildi
Requesty API call successful (preset: requesty, model: openai/gpt-4o-mini)
```

## Muammolarni hal qilish

### "Requesty API 401: Unauthorized"

Kalitni tekshiring:
```bash
# .env ichida
FREE_AI_KEY=rqa_...  # to'g'ri formatmi?
```

### "Requesty API 429: Rate Limit"

Reja limitiga yetib kelgansiz. Requesty dashboard → Usage'da tekshiring.

### "No FREE_AI_URL configured"

`.env` faylni to'g'ri sozladingizmi? Backend'ni qayta ishga tushiring:
```bash
npm run dev
```

## Narx hisoblash

Misol: 10 daqiqalik hujjatli film yaratish (AI tahlil + skript + rasmlar):

| Qadam | Token | Model (Requesty) | Narx |
|-------|-------|------------------|------|
| Niche tahlil | ~8K prompt, ~2K javob | openai/gpt-4o-mini | ~$0.0014 |
| Skript yaratish | ~12K prompt, ~4K javob | deepseek/deepseek-chat | ~$0.0024 |
| Rasm promptlari (20x) | ~40K token | openai/gpt-4o-mini | ~$0.0084 |
| **Jami** | | | **~$0.012** |

Gemini (bepul tier) bilan solishtirganda, Requesty ishonchliroq va 429 xatolari yo'q.

## Qo'shimcha

- **Requesty dokumentatsiya:** [docs.requesty.ai](https://docs.requesty.ai)
- **Model narxlari:** [requesty.ai/pricing](https://requesty.ai/pricing)
- **GitHub repo:** [requesty/ai-sdk](https://github.com/requesty/ai-sdk)

---

**Tavsiya:** Agar production'da ishlatmoqchi bo'lsangiz, Requesty'ni asosiy provider sifatida qo'ying (Gemini o'rniga), Gemini esa zaxira bo'lib qolsin. Bu 429 xatolarini deyarli yo'qotadi.
