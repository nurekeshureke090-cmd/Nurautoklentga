/**
 * Vercel Serverless — butun Express backend bitta Next.js Route Handler ichida.
 *
 * `scripts/build-backend.mjs` backendni `src/backend-bundle.cjs` ga yig'adi
 * (barcha dependency'lari bilan, native modullardan tashqari). Bu handler shu
 * bundleni yuklab, Node `IncomingMessage`/`ServerResponse` sifatida Express'ga uzatadi.
 *
 * Manzil: `/backend/*` → Express ildizi (prefikssiz): `/backend/auth/guest` → `/auth/guest`.
 *
 * Nega Next Route Handler? Vercel Next.js loyihasida `next.config` `output: standalone`
 * bilan ishlasa ham, Next serverless funksiyalar Next ichida tayyorlanadi. Shuning uchun
 * backend ham Next marshruti bo'lib, BITTA domenda, CORS'siz ishlaydi.
 *
 * Cheklovlar: fayl tizimi o'qish uchun (SQLite `/tmp` da), ffmpeg yo'q (video brauzerda).
 */
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

type ExpressApp = (req: IncomingMessage, res: ServerResponse) => void;

let cached: ExpressApp | null = null;

async function app(): Promise<ExpressApp> {
  if (!cached) {
    // Bundle `src` ichida EMAS — Next uni webpack bilan qayta yig'ib, eksportlarni buzadi.
    // Shuning uchun faylni runtime'da (loyiha ildizidan) Node'ning o'z `require` i bilan
    // yuklaymiz. `eval('require')` — webpack bu chaqiruvni o'zgartirmaydi (statik tahlil
    // qila olmaydi), aks holda u modulni "topilmadi" stub'i bilan almashtirib qo'yadi.
    // `next.config.ts` dagi `outputFileTracingIncludes` faylni serverless chiqishga qo'shadi.
    const bundlePath = path.join(process.cwd(), '_backend', 'bundle.cjs');
    // `webpackIgnore` — webpack bu importni TEGMAYDI (statik tahlil qilmaydi), shuning uchun
    // fayl runtime'da Node tomonidan yuklanadi. Busiz webpack CJS bundleni o'z moduliga
    // aylantirib, eksportlarni yo'qotadi.
    const mod = (await import(/* webpackIgnore: true */ pathToFileURL(bundlePath).href)) as {
      default?: { createApp?: () => ExpressApp };
      createApp?: () => ExpressApp;
    };
    const factory = mod.createApp ?? mod.default?.createApp;
    if (typeof factory !== 'function') {
      throw new Error(`backend bundle noto'g'ri: ${Object.keys(mod ?? {}).join(',') || "bo'sh"}`);
    }
    cached = factory();
  }
  return cached;
}

/** Node req/res ni Next Route Handler'ga "ko'prik" qilamiz */
async function readBody(req: Request): Promise<Buffer | undefined> {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  const buf = await req.arrayBuffer();
  return buf.byteLength ? Buffer.from(buf) : undefined;
}

async function handle(
  req: Request,
  ctx: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const { params } = ctx;
  const { path } = await params;
  const expressApp = await app();

  const url = new URL(req.url);
  const suffix = (path ?? []).join('/');
  const body = await readBody(req);

  // Node so'rov/javob obyektlari: Express ularni o'zining `req`/`res` i kabi ishlatadi
  return await new Promise<Response>((resolve) => {
    const chunks: Buffer[] = [];
    let status = 200;
    let headersSent = false;

    const resHeaders = new Map<string, string[]>();
    const res = {
      statusCode: 200,
      statusMessage: '',
      headersSent: false,
      finished: false,
      setHeader(name: string, value: string | string[] | number) {
        resHeaders.set(name.toLowerCase(), Array.isArray(value) ? value.map(String) : [String(value)]);
        return this;
      },
      getHeader(name: string) {
        return resHeaders.get(name.toLowerCase())?.[0];
      },
      getHeaders() {
        return Object.fromEntries([...resHeaders].map(([k, v]) => [k, v.length === 1 ? v[0] : v]));
      },
      getHeaderNames() {
        return [...resHeaders.keys()];
      },
      removeHeader(name: string) {
        resHeaders.delete(name.toLowerCase());
      },
      hasHeader(name: string) {
        return resHeaders.has(name.toLowerCase());
      },
      writeHead(code: number, hdrs?: Record<string, string | string[]>) {
        this.statusCode = code;
        headersSent = true;
        this.headersSent = true;
        if (hdrs) for (const [k, v] of Object.entries(hdrs)) this.setHeader(k, v);
        return this;
      },
      write(chunk: unknown, cb?: () => void) {
        if (typeof chunk === 'string') chunks.push(Buffer.from(chunk));
        else if (chunk instanceof Uint8Array) chunks.push(Buffer.from(chunk));
        cb?.();
        return true;
      },
      end(chunk?: unknown, cb?: () => void) {
        if (chunk) this.write(chunk);
        this.finished = true;
        const out = new Headers();
        for (const [k, values] of resHeaders) {
          if (k === 'content-length' || k === 'transfer-encoding') continue;
          for (const v of values) out.append(k, v);
        }
        status = this.statusCode ?? 200;
        resolve(
          new Response(chunks.length ? Buffer.concat(chunks) : null, {
            status,
            headers: out,
          }),
        );
        cb?.();
        return this;
      },
      flushHeaders() {},
      get socket() {
        return { remoteAddress: '127.0.0.1', remotePort: 0 };
      },
    };

    const reqLike = {
      method: req.method,
      url: `/${suffix}${url.search}`,
      originalUrl: `/${suffix}${url.search}`,
      headers: Object.fromEntries(req.headers.entries()),
      httpVersion: '1.1',
      socket: { remoteAddress: '127.0.0.1', remotePort: 0 },
      connection: { remoteAddress: '127.0.0.1' },
      readable: false,
      on: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'data' && body) handler(body);
        if (event === 'end') handler();
        return reqLike;
      },
      once: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'end') handler();
        return reqLike;
      },
      read: () => (body ? body : null),
      pipe: () => reqLike,
      push: () => true,
      resume: () => reqLike,
      pause: () => reqLike,
      setEncoding: () => reqLike,
      destroy: () => {},
      removeListener: () => reqLike,
      emit: () => true,
      getHeader: (name: string) => req.headers.get(name) ?? undefined,
      rawHeaders: [...req.headers.entries()].flat(),
      complete: true,
      aborted: false,
    };

    try {
      expressApp(reqLike as unknown as IncomingMessage, res as unknown as ServerResponse);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      resolve(
        Response.json(
          { error: 'backend_error', message },
          { status: 500 },
        ),
      );
    }
  });
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const HEAD = handle;
export const OPTIONS = handle;
