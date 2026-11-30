/**
 * Client-side error logger.
 * - Saytdagi har qanday xatoni backend /support/client-error ga yuboradi
 * - Backend esa uni logs/app-*.log faylga yozadi
 * - Network xatolarida buffer'ga tushadi va keyinroq qayta urinadi
 */

type ErrorLevel = 'error' | 'warn' | 'info';

interface ClientError {
  message: string;
  stack?: string;
  url?: string;
  level: ErrorLevel;
  ts: string;
}

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4502';

const BUFFER_KEY = 'nurauto_error_buffer';
const MAX_BUFFER = 20;
let installed = false;

function bufferPush(entry: ClientError): void {
  try {
    const raw = sessionStorage.getItem(BUFFER_KEY);
    const arr: ClientError[] = raw ? JSON.parse(raw) : [];
    arr.push(entry);
    while (arr.length > MAX_BUFFER) arr.shift();
    sessionStorage.setItem(BUFFER_KEY, JSON.stringify(arr));
  } catch {
    // ignore
  }
}

function bufferDrain(): void {
  try {
    const raw = sessionStorage.getItem(BUFFER_KEY);
    if (!raw) return;
    sessionStorage.removeItem(BUFFER_KEY);
    const arr: ClientError[] = JSON.parse(raw);
    for (const e of arr) {
      send(e, false).catch(() => bufferPush(e));
    }
  } catch {
    // ignore
  }
}

async function send(entry: ClientError, bufferOnFail = true): Promise<void> {
  try {
    const res = await fetch(`${API_BASE}/support/client-error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: entry.message,
        stack: entry.stack,
        url: entry.url,
        level: entry.level,
        ts: entry.ts,
      }),
      keepalive: true,
    });
    if (!res.ok && bufferOnFail) bufferPush(entry);
  } catch {
    if (bufferOnFail) bufferPush(entry);
  }
}

/** Xatoni logga yozish (asosiy API) */
export function logClientError(
  message: string,
  opts: { stack?: string; level?: ErrorLevel } = {}
): void {
  const entry: ClientError = {
    message: String(message).slice(0, 2000),
    stack: opts.stack?.slice(0, 4000),
    url: typeof window !== 'undefined' ? window.location.href : undefined,
    level: opts.level ?? 'error',
    ts: new Date().toISOString(),
  };

  // Fire-and-forget; network xatoda buffer'ga tushadi
  void send(entry);
}

/** Global handlerlarni o'rnatish (bir marta) */
export function installGlobalErrorLogging(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  window.addEventListener('error', (event) => {
    logClientError(event.message || 'Script error', {
      stack: event.error?.stack,
      level: 'error',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    logClientError(
      reason instanceof Error ? reason.message : String(reason ?? 'Unhandled promise rejection'),
      { stack: reason instanceof Error ? reason.stack : undefined, level: 'error' }
    );
  });

  // Sahifa yukilganda buffer'dagi eski xatolarni yuborish
  bufferDrain();
}
