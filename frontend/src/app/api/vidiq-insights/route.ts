import { composioOwner } from '@/server/composio/youtube';
import { getVidiqInsights } from '@/server/composio/vidiq';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;
const headers = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff' };

export async function POST(request: Request) {
  try {
    const origin = new URL(request.headers.get('origin') ?? '');
    if (origin.host.toLowerCase() !== request.headers.get('host')?.toLowerCase()) return Response.json({ error: 'So‘rov manbasi noto‘g‘ri.' }, { status: 403, headers });
  } catch { return Response.json({ error: 'So‘rov manbasi noto‘g‘ri.' }, { status: 403, headers }); }
  try {
    // vidIQ credits are shared; only signed-in (non-guest) users may spend them.
    composioOwner(request.headers.get('authorization'));
    const body = await request.text();
    if (body.length > 1024) return Response.json({ error: 'So‘rov noto‘g‘ri.' }, { status: 400, headers });
    let niche: unknown;
    try { niche = (JSON.parse(body) as { niche?: unknown }).niche; } catch { niche = undefined; }
    if (typeof niche !== 'string' || !/^[a-z_]{1,40}$/.test(niche)) return Response.json({ error: 'Nisha noto‘g‘ri.' }, { status: 400, headers });
    return Response.json(await getVidiqInsights(niche), { headers });
  } catch (error) {
    const message = error instanceof Error ? error.message : '';
    if (message === 'AUTH_REQUIRED') return Response.json({ error: 'vidIQ tahlili uchun saytga shaxsiy Google hisobingiz bilan kiring.' }, { status: 401, headers });
    if (message === 'INVALID_NICHE') return Response.json({ error: 'Bu nisha uchun vidIQ tahlili yo‘q.' }, { status: 400, headers });
    if (message === 'NOT_CONFIGURED') return Response.json({ code: 'NOT_CONFIGURED', error: 'vidIQ hali ulanmagan: serverga COMPOSIO_API_KEY va COMPOSIO_VIDIQ_CONNECTED_ACCOUNT_ID qo‘shilishi kerak.' }, { status: 503, headers });
    if (message === 'NO_CREDITS') return Response.json({ code: 'NO_CREDITS', error: 'vidIQ akkauntida kredit tugagan. vidIQ tarifini yangilang.' }, { status: 402, headers });
    return Response.json({ error: 'vidIQ tahlilini olib bo‘lmadi. Keyinroq qayta urinib ko‘ring.' }, { status: 502, headers });
  }
}
