import { NextRequest, NextResponse } from 'next/server';

export const runtime = 'nodejs';
export const maxDuration = 60;

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildCinematicFallbackSvg(prompt: string, seed: number): string {
  const palettes = [
    { bg1: '#070b16', bg2: '#162038', glow: '#22d3ee', accent: '#f43f5e' },
    { bg1: '#12081c', bg2: '#2a123d', glow: '#a855f7', accent: '#fbbf24' },
    { bg1: '#071714', bg2: '#11332b', glow: '#10b981', accent: '#38bdf8' },
    { bg1: '#1a0f08', bg2: '#361c10', glow: '#f59e0b', accent: '#ef4444' },
  ];
  const p = palettes[Math.abs(seed) % palettes.length]!;
  const cleanTitle = escapeXml(prompt.replace(/^Cinematic 4K[^,]*,\s*/i, '').slice(0, 90));

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720" width="1280" height="720">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${p.bg1}"/>
        <stop offset="55%" stop-color="${p.bg2}"/>
        <stop offset="100%" stop-color="#04060b"/>
      </linearGradient>
      <radialGradient id="rim" cx="72%" cy="38%" r="52%">
        <stop offset="0%" stop-color="${p.glow}" stop-opacity="0.42"/>
        <stop offset="45%" stop-color="${p.accent}" stop-opacity="0.14"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="vignette" cx="50%" cy="50%" r="70%">
        <stop offset="55%" stop-color="#000000" stop-opacity="0"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0.78"/>
      </radialGradient>
    </defs>
    <rect width="1280" height="720" fill="url(#bg)"/>
    <rect width="1280" height="720" fill="url(#rim)"/>
    <g opacity="0.22" stroke="${p.glow}" stroke-width="1.5" fill="none">
      <circle cx="920" cy="275" r="140"/>
      <circle cx="920" cy="275" r="220" stroke-dasharray="8 12"/>
      <path d="M 0 560 Q 640 480 1280 570" stroke="${p.accent}" stroke-width="2"/>
    </g>
    <g fill="#05070e" opacity="0.85">
      <polygon points="0,720 0,520 260,430 520,545 820,410 1120,515 1280,460 1280,720"/>
    </g>
    <rect width="1280" height="720" fill="url(#vignette)"/>
    <rect x="48" y="590" width="1184" height="76" rx="14" fill="#050811" fill-opacity="0.72" stroke="${p.glow}" stroke-opacity="0.35"/>
    <text x="76" y="636" fill="#e2e8f0" font-family="system-ui, -apple-system, sans-serif" font-size="22" font-weight="700">${cleanTitle}</text>
  </svg>`;

  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf-8').toString('base64')}`;
}

async function generate16x9Image(
  prompt: string,
  seed: number
): Promise<{ imageUrl: string; mimeType: string; size: number; provider: string }> {
  const shortPrompt = prompt.slice(0, 420);
  const encoded = encodeURIComponent(shortPrompt);

  const candidates = [
    {
      provider: 'pollinations-flux',
      url: `https://image.pollinations.ai/prompt/${encoded}?width=1280&height=720&seed=${seed}&nologo=true&model=flux`,
    },
    {
      provider: 'pollinations-turbo',
      url: `https://image.pollinations.ai/prompt/${encoded}?width=1280&height=720&seed=${seed}&nologo=true&model=turbo`,
    },
    {
      provider: 'pollinations-default',
      url: `https://pollinations.ai/p/${encoded}?width=1280&height=720&seed=${seed}&nologo=true`,
    },
  ];

  for (const item of candidates) {
    try {
      const res = await fetch(item.url, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        signal: AbortSignal.timeout(14000),
      });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.byteLength > 2048) {
        return {
          imageUrl: `data:${contentType};base64,${buf.toString('base64')}`,
          mimeType: contentType,
          size: buf.byteLength,
          provider: item.provider,
        };
      }
    } catch {
      // try next candidate
    }
  }

  const fallbackUrl = buildCinematicFallbackSvg(shortPrompt, seed);
  return {
    imageUrl: fallbackUrl,
    mimeType: 'image/svg+xml',
    size: fallbackUrl.length,
    provider: 'cinematic-svg',
  };
}

export async function GET(req: NextRequest) {
  const test = req.nextUrl.searchParams.get('test');
  if (test) {
    const res = await generate16x9Image(
      'Cinematic dark mysterious corridor with glowing light, 16:9 YouTube thumbnail',
      42
    );
    return NextResponse.json({
      success: true,
      provider: res.provider,
      mimeType: res.mimeType,
      size: res.size,
    });
  }
  return NextResponse.json({ success: true, status: 'ready' });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      prompt?: string;
      seed?: number;
    };

    const prompt = (body.prompt || '').trim();
    if (!prompt) {
      return NextResponse.json(
        { success: false, message: "Prompt bo'sh bo'lmasligi kerak" },
        { status: 400 }
      );
    }

    const seed = body.seed ?? Math.floor(Math.random() * 1_000_000);
    const data = await generate16x9Image(prompt, seed);

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Rasm yaratishda xatolik';
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}
