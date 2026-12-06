import { createComposioSession, hasActiveYoutube, safeConnectUrl, scopesMatch } from '@/server/composio/youtube';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const headers = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' };

export async function POST(request: Request) {
  try {
    const origin = new URL(request.headers.get('origin') ?? '');
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (origin.host.toLowerCase() !== request.headers.get('host')?.toLowerCase() || !['http:', 'https:'].includes(origin.protocol) || (proto && `${proto}:` !== origin.protocol)) return Response.json({error:'So‘rov manbasi noto‘g‘ri.'},{status:403,headers});
  } catch { return Response.json({error:'So‘rov manbasi noto‘g‘ri.'},{status:403,headers}); }
  const action = new URL(request.url).searchParams.get('action');
  if (!['status','connect'].includes(action ?? '')) return Response.json({error:'Noto‘g‘ri amal.'},{status:400,headers});
  try {
    const {session, scopes} = await createComposioSession(request.headers.get('authorization'));
    const connected = await hasActiveYoutube(session);
    if (action === 'status') return Response.json({connected,scopes},{headers});
    const body = await request.text();
    if (body.length > 8192) return Response.json({error:'Rozilik ma’lumoti noto‘g‘ri.'},{status:400,headers});
    let expected: unknown;
    try { expected = (JSON.parse(body) as {scopes?:unknown}).scopes; } catch { return Response.json({error:'Avval ruxsatlarni tekshiring.'},{status:400,headers}); }
    if (!scopesMatch(expected,scopes)) return Response.json({error:'Ruxsatlar o‘zgardi. Qayta tekshirib, rozilik bering.'},{status:409,headers});
    if (connected) return Response.json({connected,scopes},{headers});
    const connection = await session.authorize('youtube');
    const url = safeConnectUrl(connection.redirectUrl);
    if (!url) throw new Error('INVALID_CONNECT_URL');
    return Response.json({connected:false, url, scopes},{headers});
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    const status = message === 'AUTH_REQUIRED' ? 401 : message === 'NOT_CONFIGURED' || message === 'YOUTUBE_CONFIG_REQUIRED' ? 503 : 502;
    const text = message === 'AUTH_REQUIRED' ? 'Composio uchun saytga shaxsiy Google hisobingiz bilan kiring. Mehmon hisobi qo‘llanmaydi.' : message === 'NOT_CONFIGURED' ? 'Composio serverda hali sozlanmagan.' : message === 'YOUTUBE_CONFIG_REQUIRED' ? 'Composio YouTube scope’larini tasdiqlab bo‘lmadi. Administrator sozlamani tekshirsin.' : 'Composio ulanishi tekshirilmadi. Keyinroq qayta urinib ko‘ring.';
    return Response.json({error:text},{status,headers});
  }
}
