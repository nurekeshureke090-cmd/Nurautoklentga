import type { Request } from 'express';
import { GeminiClient, type GenerateOptions, type GenerateResponse } from './gemini.client.js';

// Fixed host: never turn this integration into an arbitrary URL/SSRF proxy.
const BASE = 'https://api.experientiallabs.ai';
export class GatewayError extends Error { constructor(message: string, readonly status = 502) { super(message); } }
export function gatewaySelection(req: Request, requireModel = true): { key: string; model: string } | null {
  if (req.header('x-nurauto-provider') !== 'experiential') return null;
  const key = (req.header('x-experiential-key') ?? '').trim();
  const model = (req.header('x-experiential-model') ?? '').trim();
  if (!key || key.length > 500 || /[^\x21-\x7e]/.test(key)) throw new GatewayError('Experiential API kalitini tekshiring.', 400);
  if (requireModel && !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(model)) throw new GatewayError('Model nomini tekshiring.', 400);
  return { key, model };
}
function statusError(status: number, operation: 'models' | 'generation'): GatewayError {
  // 401 must not escape as our site's session 401 (the browser would log the user out).
  if (status === 401) return new GatewayError('Experiential kalitni qabul qilmadi (HTTP 401). Faol Experiential API kalitini tekshiring; eski yoki bekor qilingan kalit ishlamaydi.', 403);
  if (status === 403) return new GatewayError(operation === 'models' ? 'Experiential model ro‘yxatiga ruxsat bermadi (HTTP 403). Kalitning hisob va tashkilot ruxsatlarini tekshiring.' : 'Experiential bu so‘rov yoki modelga ruxsat bermadi (HTTP 403). Model ID va hisob ruxsatlarini tekshiring.', 403);
  if (status === 402) return new GatewayError('Experiential to‘lovni talab qildi (HTTP 402). Hisobingizdagi balans va to‘lov holatini tekshiring.', 402);
  if (status === 429) return new GatewayError('Experiential so‘rovni chekladi (HTTP 429). Biroz kuting; davom etsa hisob limiti yoki tanlangan model holatini tekshiring.', 429);
  if (status === 400) return new GatewayError('Experiential so‘rovni qabul qilmadi (HTTP 400). Model ushbu so‘rovni qo‘llamasligi yoki so‘rov hajmi mos kelmasligi mumkin. Model va davomiylikni tekshiring.', 502);
  if (status === 404) return new GatewayError('Experiential manzil yoki modelni topmadi (HTTP 404). Model ID ni tekshiring.', 502);
  return new GatewayError(`Experiential xizmati javob bermadi (HTTP ${status}).`, 502);
}
export class ExperientialClient extends GeminiClient {
  constructor(private readonly config: { key: string; model: string }) { super({ apiKey: '', model: config.model }); }
  override async generate(systemPrompt: string, userPrompt: string, options: GenerateOptions = {}): Promise<GenerateResponse> {
    if (systemPrompt.length + userPrompt.length > 200000) throw new GatewayError('AI so‘rovi juda katta.', 400);
    let res: Response;
    try {
      res = await fetch(`${BASE}/v1/messages`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(50000),
        headers: { 'content-type': 'application/json', 'x-api-key': this.config.key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: this.config.model, system: systemPrompt, max_tokens: Math.min(32768, Math.max(128, options.maxOutputTokens ?? 4096)), messages: [{ role: 'user', content: userPrompt }] }),
      });
    } catch (error) {
      const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      throw new GatewayError(timeout ? 'Experiential javobi vaqtida kelmadi. So‘rov hisobda bajarilgan va xarajat bo‘lgan bo‘lishi mumkin; qayta urinishdan oldin hisob tarixini tekshiring.' : 'Experiential xizmatiga ulanib bo‘lmadi. So‘rov holati noma’lum; qayta urinishdan oldin hisob tarixini tekshiring.', 503);
    }
    if (!res.ok) throw statusError(res.status, 'generation');
    const result = await res.json().catch(() => null) as { content?: Array<{ type?: string; text?: string }>; stop_reason?: string; usage?: { input_tokens?: number; output_tokens?: number } } | null;
    if (result?.stop_reason === 'max_tokens') throw new GatewayError('AI javobi to‘liq emas. Boshqa model yoki qisqaroq davomiylik bilan urinib ko‘ring.');
    const text = result?.content?.filter(x => x.type === 'text' && typeof x.text === 'string').map(x => x.text).join('\n').trim() ?? '';
    if (!text || text.length > 250000) throw new GatewayError('Experiential yaroqli javob qaytarmadi.');
    const input = result?.usage?.input_tokens ?? 0, output = result?.usage?.output_tokens ?? 0;
    return { text, usage: { promptTokens: input, candidatesTokens: output, totalTokens: input + output } };
  }
}
export function clientForRequest(req: Request, fallback: GeminiClient): GeminiClient {
  const selected = gatewaySelection(req);
  return selected ? new ExperientialClient(selected) : fallback;
}
export async function listExperientialModels(key: string): Promise<string[]> {
  let res: Response;
  try { res = await fetch(`${BASE}/v1/models`, { headers: { authorization: `Bearer ${key}` }, redirect: 'error', signal: AbortSignal.timeout(15000) }); }
  catch { throw new GatewayError('Model ro‘yxatini olib bo‘lmadi.', 503); }
  if (!res.ok) throw statusError(res.status, 'models');
  const json = await res.json().catch(() => null) as { data?: Array<{ id?: unknown }> } | null;
  if (!Array.isArray(json?.data)) throw new GatewayError('Model ro‘yxati noto‘g‘ri formatda.');
  return [...new Set(json.data.map(x => x.id).filter((v): v is string => typeof v === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,119}$/.test(v)))].slice(0, 1000).sort();
}
