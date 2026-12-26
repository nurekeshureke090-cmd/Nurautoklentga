# 🚀 NurAuto - Faqat Requesty.ai

## ✅ O'zgarishlar

### ❌ Olib tashlandi:
- Google Gemini SDK (`@google/genai`)
- Groq SDK (`groq-sdk`)
- Pollinations API
- Barcha bepul fallback'lar

### ✅ Qolgan:
- **Faqat Requesty.ai** - yagona AI provider
- Ko'p modellar bilan avtomatik fallback
- 100+ modelga kirish (OpenAI, Anthropic, Google, DeepSeek, Mistral)

---

## 📦 O'rnatish

### 1. Requesty.ai hisobi

1. [requesty.ai](https://requesty.ai) → Sign up
2. Dashboard → API Keys → Create
3. Kalitni nusxalang: `rqa_...`

### 2. Environment Variables

#### Vercel (production)

```
FREE_AI_URL = requesty
FREE_AI_KEY = rqa_your_key_here
FREE_AI_MODELS = openai/gpt-4o-mini,anthropic/claude-haiku-5-5,deepseek/deepseek-chat
```

#### Lokal

`backend/.env`:
```bash
FREE_AI_URL=requesty
FREE_AI_KEY=rqa_...
FREE_AI_MODELS=openai/gpt-4o-mini,anthropic/claude-haiku-5-5,deepseek/deepseek-chat
```

### 3. Install & Build

```bash
# Backend
cd backend
npm install
npm run build

# Frontend
cd ../frontend
npm install
npm run build
```

---

## 🎯 Modellar

### Tavsiya qilinadigan kombinatsiya

```
FREE_AI_MODELS=openai/gpt-4o-mini,anthropic/claude-haiku-5-5,deepseek/deepseek-chat
```

| Model | Narx (input/output per 1M) | Vazifa |
|-------|---------------------------|--------|
| `openai/gpt-4o-mini` | $0.15 / $0.60 | Tez, arzon, yaxshi sifat |
| `anthropic/claude-haiku-5-5` | $0.10 / $0.50 | Juda tez fallback |
| `deepseek/deepseek-chat` | $0.14 / $0.28 | Eng arzon zaxira |

### Boshqa modellar

```
# Maksimal sifat
FREE_AI_MODELS=openai/gpt-4-turbo,anthropic/claude-sonnet-5-6,google/gemini-2.5-pro

# Maksimal tejamkorlik
FREE_AI_MODELS=deepseek/deepseek-chat,openai/gpt-4o-mini,google/gemini-2.0-flash
```

---

## 🔧 Kod o'zgarishlari

### `backend/src/modules/ai/gemini.client.ts`

**Eski:**
```typescript
import { GoogleGenAI } from '@google/genai';
import { Groq } from 'groq-sdk';

// Gemini → Groq → Pollinations → ...
```

**Yangi:**
```typescript
// Faqat Requesty.ai
// Ko'p modellar bilan avtomatik fallback

export class GeminiClient {
  private config: RequestyConfig;
  
  async generate(...) {
    // Requesty API chaqiruvi
    // Model1 xato → Model2 → Model3
  }
}
```

### `backend/package.json`

**Olib tashlandi:**
```json
"@google/genai": "^2.15.0",
"groq-sdk": "^1.5.0"
```

---

## 🚀 Deploy

### Vercel

1. GitHub push qiling
2. Vercel avtomatik deploy qiladi
3. Environment Variables'ni tekshiring:
   - `FREE_AI_URL=requesty`
   - `FREE_AI_KEY=rqa_...`
   - `FREE_AI_MODELS=...`

### Local

```bash
# Backend
cd backend
npm run dev

# Frontend
cd frontend
npm run dev
```

---

## 📊 Narxlar

### 10 daqiqalik hujjatli film

| Qadam | Tokenlar | Narx |
|-------|----------|------|
| Niche tahlil | ~10K | $0.0015 |
| Skript yaratish | ~16K | $0.0030 |
| Rasm promptlari (20x) | ~40K | $0.0084 |
| **Jami** | | **~$0.013** |

### Oylik (100 video)

```
100 video × $0.013 = $1.30/oy
```

**Juda arzon va ishonchli!**

---

## 🛠️ Troubleshooting

### "FREE_AI_KEY sozlanmagan"

Vercel → Settings → Environment Variables → `FREE_AI_KEY=rqa_...`

### "Barcha 3 ta model ishlamadi"

1. Requesty dashboard → Usage → kredit qoldig'ini ko'ring
2. Agar 0 bo'lsa, kredit qo'shing ($10-20 kifoya)

### Build xatosi

```bash
# Esbuild dependency o'rnatish
cd frontend
npm install --save-dev esbuild

# Qayta build qilish
npm run build
```

---

## 📝 Muhim

- **Gemini, Groq, Pollinations kerak emas**
- **Faqat Requesty.ai** - yagona provider
- **Ko'p modellar** - avtomatik fallback
- **Oson sozlash** - 3 ta env variable

---

**Versiya:** 2.0.0 (Requesty-only)  
**Sana:** 2026-12-27
