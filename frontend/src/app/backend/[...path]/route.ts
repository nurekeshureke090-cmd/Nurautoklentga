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
import { backendCookiePath } from '@/lib/backend-cookie-path';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
// Next.js requires a statically analyzable literal for route segment config.
export const maxDuration = 60;

type ExpressApp = (req: IncomingMessage, res: ServerResponse) => void;

let cached: ExpressApp | null = null;

async function app(): Promise<ExpressApp> {
  if (!cached) {
    // Bundle `src` ichida EMAS — Next uni webpack bilan qayta yig'ib, eksportlarni buzadi.
    // Shuning uchun faylni runtime'da (loyiha ildizidan) Node'ning o'z `require` i bilan
    // yuklaymiz. `eval('require')` — webpack bu chaqiruvni o'zgartirmaydi (statik tahlil
    // qila olmaydi), aks holda u modulni "topilmadi" stub'i bilan almashtirib qo'yadi.
    // `next.config.ts` dagi `outputFileTracingIncludes` faylni serverless chiqishga qo'shadi.
    // Serverless funksiyada ishchi papka loyiha ildizi bo'lmasligi mumkin,
    // shuning uchun bir necha joydan qidiramiz.
    const candidates = [
      path.join(process.cwd(), '_backend', 'bundle.cjs'),
      path.join(process.cwd(), 'frontend', '_backend', 'bundle.cjs'),
      path.join(process.cwd(), '..', '_backend', 'bundle.cjs'),
    ];

    const { existsSync } = await import('node:fs');
    const bundlePath = candidates.find((c) => existsSync(c));
    if (!bundlePath) {
      throw new Error(
        `backend bundle topilmadi. Qaralgan joylar: ${candidates.join(' | ')}. ` +
        `cwd=${process.cwd()}`,
      );
    }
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

  // Bundle yuklanmasa Next bo'sh 500 qaytaradi va sabab ko'rinmaydi.
  // Shuning uchun xatoni ushlab, o'qiladigan javob beramiz.
  let expressApp: ExpressApp;
  try {
    expressApp = await app();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return Response.json(
      {
        error: 'backend_bundle_error',
        message,
        hint: "Vercel'da Root Directory `frontend` ekanini va build buyrug'i `npm run build` ekanini tekshiring.",
      },
      { status: 500 },
    );
  }

  const url = new URL(req.url);
  const suffix = (path ?? []).join('/');
  const body = await readBody(req);

  // Node so'rov/javob obyektlari: Express ularni o'zining `req`/`res` i kabi ishlatadi
  return await new Promise<Response>((resolve) => {
    /**
     * MUHIM (tana yo'qolishi siri shu yerda edi):
     * `body-parser` birinchi navbatda `on-finished` bilan so'rovni tekshiradi:
     *
     *   isFinished(req) → msg.upgrade || !socket || !socket.readable || (msg.complete && !msg.readable)
     *
     * Ya'ni socket'da `readable` xossasi BO'LMASA, u `!socket.readable === true` deb
     * "so'rov allaqachon tugagan" xulosasiga keladi va POST tanasini UMUMAN o'qimaydi
     * (`req.body = undefined`). Shuning uchun socket haqiqiy `net.Socket` ga o'xshab
     * `readable/writable` xossalari va `on/once/removeListener` metodlariga ega bo'lishi shart.
     */
    const fakeSocket = () => ({
      readable: true,
      writable: true,
      destroyed: false,
      remoteAddress: '127.0.0.1',
      remotePort: 0,
      on: () => {},
      once: () => {},
      addListener: () => {},
      removeListener: () => {},
      emit: () => true,
      setTimeout: () => {},
      setNoDelay: () => {},
      setKeepAlive: () => {},
      destroy: () => {},
      end: () => {},
      write: () => true,
    });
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
        const values = resHeaders.get(name.toLowerCase());
        return values?.length === 1 ? values[0] : values;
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
          for (const v of values) {
            // Express runs without /backend, but browser cookies must use the public prefix.
            const cookie = k === 'set-cookie' ? backendCookiePath(v) : v;
            out.append(k, cookie);
          }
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
        return fakeSocket();
      },
    };

    const reqLike = {
      method: req.method,
      url: `/${suffix}${url.search}`,
      originalUrl: `/${suffix}${url.search}`,
      headers: (() => {
        const h = Object.fromEntries(req.headers.entries());
        // Tana bor bo'lsa content-length ni aniq qilib qo'yamiz — aks holda
        // Express/body-parser 0 deb o'ylab, tanani o'qimaydi.
        if (body) h['content-length'] = String(body.byteLength);
        return h;
      })(),
      httpVersion: '1.1',
      socket: fakeSocket(),
      connection: fakeSocket(),
      readable: true,
      /**
       * Express body-parser tanani `on('data')` + `on('end')` orqali o'qiydi.
       * MUHIM: `data` eventi listener ULANGANDAN keyin yuborilishi kerak, va
       * `end` dan keyin boshqa listener chaqirilmasligi kerak. Avvalgi kod
       * ikkalasini bir zumda chaqirardi — body-parser ulgurmasdan `end` ni
       * ko'rib, tanani bo'sh deb hisoblardi (POST body yo'qolardi).
       * Endi har bir listener o'zining `data` + `end` ini oladi (microtask).
       */
      on: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'data' && body) queueMicrotask(() => handler(body));
        if (event === 'end') queueMicrotask(() => handler());
        return reqLike;
      },
      once: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'data' && body) queueMicrotask(() => handler(body));
        if (event === 'end') queueMicrotask(() => handler());
        return reqLike;
      },
      // Node stream'larida mavjud bo'lgan interfeys elementlari
      listeners: (event: string) => [],
      listenerCount: () => 0,
      emit: () => true,
      addListener: (event: string, handler: (...args: unknown[]) => void) => {
        if (event === 'data' && body) queueMicrotask(() => handler(body));
        if (event === 'end') queueMicrotask(() => handler());
        return reqLike;
      },
      read: () => (body ? body : null),
      // Express body-parser ba'zi yo'llarda `req.body` / `req._body` ni tekshiradi
      body: undefined as unknown,
      _body: false,
      pipe: () => reqLike,
      push: () => true,
      resume: () => reqLike,
      pause: () => reqLike,
      setEncoding: () => reqLike,
      destroy: () => {},
      removeListener: () => reqLike,
      getHeader: (name: string) => req.headers.get(name) ?? undefined,
      rawHeaders: [...req.headers.entries()].flat(),
      // `complete: false` — tana hali o'qilmagan. `true` bo'lsa body-parser
      // "so'rov tugagan" deb hisoblab, tanani o'qimay qo'yardi.
      complete: false,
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

/**
 * Diagnostika: `/backend/diag`
 *
 * Bundle yuklanmasa ham javob beradi — shuning uchun Express'ga bog'liq emas.
 * Vercel'da "bo'sh 500" bo'lganda haqiqiy sababni ko'rsatadi (fayl bormi,
 * yuklanadimi, qanday xato).
 */
async function diag(): Promise<Response> {
  const bundlePath = path.join(process.cwd(), '_backend', 'bundle.cjs');
  const info: Record<string, unknown> = {
    node: process.version,
    cwd: process.cwd(),
    bundlePath,
    bundleExists: false,
    bundleSize: 0,
    appLoaded: false,
    error: null as string | null,
  };
  try {
    const fs = await import('node:fs');
    const st = fs.statSync(bundlePath);
    info.bundleExists = true;
    info.bundleSize = st.size;
  } catch (e) {
    info.error = `stat: ${e instanceof Error ? e.message : String(e)}`;
  }
  try {
    const app = await Promise.race([
      (await import(/* webpackIgnore: true */ pathToFileURL(bundlePath).href)) as {
        createApp?: unknown;
      },
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout 25s')), 25_000)),
    ]);
    const factory = (app as { createApp?: () => unknown }).createApp;
    info.createAppType = typeof factory;
    if (typeof factory === 'function') {
      factory();
      info.appLoaded = true;
    }
  } catch (e) {
    info.error = `${info.error ? `${info.error} | ` : ''}load: ${
      e instanceof Error ? `${e.message}\n${e.stack ?? ''}` : String(e)
    }`;
  }
  return Response.json(info, { status: 200 });
}

/** Butun handler'ni o'raymiz: kutilmagan xato "bo'sh 500" bo'lmasin, sabab ko'rinsin */
async function guarded(
  req: Request,
  ctx: { params: Promise<{ path?: string[] }> },
): Promise<Response> {
  const { path: segs } = await ctx.params;
  if ((segs ?? []).join('/') === 'diag') return diag();
  try {
    return await handle(req, ctx);
  } catch (error) {
    const message = error instanceof Error ? `${error.message}\n${error.stack ?? ''}` : String(error);
    return Response.json(
      { error: 'proxy_crash', message: message.slice(0, 1200) },
      { status: 500 },
    );
  }
}

type Ctx = { params: Promise<{ path?: string[] }> };

export const GET = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const POST = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const PUT = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const PATCH = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const DELETE = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const HEAD = (req: Request, ctx: Ctx) => guarded(req, ctx);
export const OPTIONS = (req: Request, ctx: Ctx) => guarded(req, ctx);
