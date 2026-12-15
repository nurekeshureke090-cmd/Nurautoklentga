// Small shared Pollinations text helpers for the horror studio (keyless, no site tokens sent).

const ENDPOINT = 'https://text.pollinations.ai/openai';

function limitError(retry: number): Error {
  return new Error(`Pollinations bepul limiti band. ${Number.isFinite(retry) && retry > 0 ? `${Math.ceil(retry)} soniyadan` : 'Birozdan'} so‘ng qayta urinib ko‘ring.`);
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Bekor qilindi', 'AbortError'));
    const t = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve(); }, ms);
    const onAbort = () => { clearTimeout(t); reject(new DOMException('Bekor qilindi', 'AbortError')); };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

async function once(prompt: string, maxTokens: number, signal: AbortSignal | undefined, timeoutMs: number): Promise<{ text?: string; status: number; retry: number }> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
  signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let response: Response;
    try {
      response = await fetch(ENDPOINT, {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal,
        body: JSON.stringify({ model: 'openai-fast', messages: [{ role: 'user', content: prompt }], max_tokens: maxTokens }),
      });
    } catch (e) {
      if (signal?.aborted) throw new DOMException('Bekor qilindi', 'AbortError');
      throw new Error('Pollinations bilan bog‘lanib bo‘lmadi. Internetni tekshirib, keyinroq qayta urinib ko‘ring.');
    }
    const retry = Number(response.headers.get('Retry-After'));
    if (response.status === 402 || response.status === 429) return { status: response.status, retry };
    if (!response.ok) throw new Error('Pollinations matn xizmati hozir ishlamayapti. Keyinroq qayta urinib ko‘ring.');
    const payload = await response.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const text = payload?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim() || text.length > 200000) throw new Error('Pollinations to‘liq javob qaytarmadi. Qayta urinib ko‘ring.');
    return { text, status: 200, retry };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

/** Raw text answer. On 429 with Retry-After <= 45 s waits once and retries. */
export async function askText(prompt: string, maxTokens: number, signal?: AbortSignal): Promise<string> {
  const timeout = maxTokens > 3000 ? 120_000 : 60_000;
  let r = await once(prompt, maxTokens, signal, timeout);
  if (r.status === 429 && Number.isFinite(r.retry) && r.retry > 0 && r.retry <= 45) {
    await sleep(Math.ceil(r.retry) * 1000 + 250, signal);
    r = await once(prompt, maxTokens, signal, timeout);
  }
  if (r.text === undefined) throw limitError(r.retry);
  return r.text.trim();
}

/** Extracts and parses the first balanced {...} or [...] block. */
export function parseFirstJson<T>(text: string): T {
  const cleaned = text.replace(/```(?:json)?/gi, '');
  for (let i = 0; i < cleaned.length; i++) {
    const open = cleaned[i];
    if (open !== '{' && open !== '[') continue;
    const close = open === '{' ? '}' : ']';
    let depth = 0, inStr = false, esc = false;
    for (let j = i; j < cleaned.length; j++) {
      const c = cleaned[j];
      if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
      if (c === '"') inStr = true;
      else if (c === open) depth++;
      else if (c === close && --depth === 0) {
        try { return JSON.parse(cleaned.slice(i, j + 1)) as T; } catch { break; }
      }
    }
  }
  throw new Error('Pollinations to‘g‘ri JSON qaytarmadi. Qayta urinib ko‘ring.');
}

export async function askJson<T>(prompt: string, maxTokens: number, signal?: AbortSignal): Promise<T> {
  return parseFirstJson<T>(await askText(prompt, maxTokens, signal));
}
