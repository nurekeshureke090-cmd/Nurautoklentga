/** Text providers for Horror Studio; no provider is substituted silently. */
import { aiApi, ApiError } from '@/lib/api';

export type HorrorAiMode = 'server' | 'local';
export interface HorrorTextAI {
  text(prompt: string, maxTokens: number, signal?: AbortSignal): Promise<string>;
  json<T>(prompt: string, maxTokens: number, signal?: AbortSignal): Promise<T>;
}

export class HorrorJsonError extends Error {
  constructor() { super('Tanlangan AI to‘g‘ri JSON qaytarmadi. Qayta urinib ko‘ring.'); this.name = 'HorrorJsonError'; }
}

export function parseHorrorJson<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  for (let i = 0; i < cleaned.length; i++) {
    const open = cleaned[i];
    if (open !== '{' && open !== '[') continue;
    const close = open === '{' ? '}' : ']';
    let depth = 0, inString = false, escaped = false;
    for (let j = i; j < cleaned.length; j++) {
      const c = cleaned[j];
      if (inString) { if (escaped) escaped = false; else if (c === '\\') escaped = true; else if (c === '"') inString = false; continue; }
      if (c === '"') inString = true;
      else if (c === open) depth++;
      else if (c === close && --depth === 0) {
        try { return JSON.parse(cleaned.slice(i, j + 1)) as T; } catch { break; }
      }
    }
  }
  throw new HorrorJsonError();
}

// A single bounded wait after an explicit gateway 429; never retry a timeout or
// replay a request with an unknown billing/result state.
export async function waitForHorrorQuota(seconds:number, signal?:AbortSignal) {
  if(signal?.aborted)throw new DOMException('Bekor qilindi','AbortError');
  return new Promise<void>((resolve,reject)=>{
    const done=()=>{signal?.removeEventListener('abort',cancel);resolve();};
    const timer=setTimeout(done,seconds*1000);
    const cancel=()=>{clearTimeout(timer);signal?.removeEventListener('abort',cancel);reject(new DOMException('Bekor qilindi','AbortError'));};
    signal?.addEventListener('abort',cancel,{once:true});
  });
}
export function createHorrorTextAI(mode: HorrorAiMode, progress: (message: string) => void, gateway?:{model:string;fallbacks:string[];onModel?:(model:string)=>void}): HorrorTextAI {
  const text = async (prompt: string, maxTokens: number, signal?: AbortSignal): Promise<string> => {
    if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
    if(mode==='server'&&gateway){
      const request=()=>aiApi.horrorGatewayText(prompt,maxTokens,gateway.model,gateway.fallbacks,signal);
      let result;
      try{result=await request();}
      catch(error){
        const backoff=error instanceof ApiError&&error.status===429&&error.data&&typeof error.data==='object'?(error.data as {retryAfterSeconds?:unknown}).retryAfterSeconds:undefined;
        if(typeof backoff!=='number'||!Number.isFinite(backoff)||backoff<1||backoff>90)throw error;
        progress('Gateway kvotasi: '+Math.ceil(backoff)+' soniya kutib, bir marta davom ettiriladi. Tayyor boblar saqlangan.');
        await waitForHorrorQuota(Math.ceil(backoff)+1,signal);
        result=await request();
      }
      if(!result.text?.trim())throw new Error('FreeLLMAPI matn qaytarmadi.');
      gateway.onModel?.(result.actualModel||result.model);
      return result.text;
    }
    if (mode === 'server') return aiApi.horrorText(prompt, maxTokens, signal);
    if (mode === 'local') return (await import('@/lib/local-ai')).localHorrorText(prompt, maxTokens, progress, signal);
    throw new Error('AI tanlovi noto‘g‘ri.');
  };
  return { text, async json<T>(prompt: string, maxTokens: number, signal?: AbortSignal) { return parseHorrorJson<T>(await text(prompt, maxTokens, signal)); } };
}
