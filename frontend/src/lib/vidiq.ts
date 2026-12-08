import { getAccessToken } from '@/lib/security';

export type VidiqInsights = {
  keyword: string;
  keywords: Array<{ keyword: string; volume?: number; competition?: number; overall?: number }>;
  outliers: Array<{ videoId: string; title: string; channelTitle?: string; views?: number; breakoutScore?: number; publishedAt?: string }>;
  notes: string[];
  errors: string[];
};

export class VidiqError extends Error {
  constructor(message: string, readonly code?: string) { super(message); }
}

export async function fetchVidiqInsights(niche: string, signal?: AbortSignal): Promise<VidiqInsights> {
  const token = getAccessToken();
  if (!token) throw new VidiqError('vidIQ tahlili uchun saytga kiring.', 'AUTH_REQUIRED');
  const response = await fetch('/api/vidiq-insights', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ niche }),
    cache: 'no-store',
    signal,
  });
  const data = await response.json().catch(() => null) as (VidiqInsights & { error?: string; code?: string }) | null;
  if (!response.ok || !data || !Array.isArray(data.keywords) || !Array.isArray(data.outliers)) {
    throw new VidiqError(data?.error || 'vidIQ tahlilini olib bo‘lmadi.', data?.code);
  }
  return data;
}
