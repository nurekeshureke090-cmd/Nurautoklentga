import { isYouTubeConnected, youtubeApi } from '@/lib/api';
import { fetchMyChannel, loadToken } from '@/lib/youtube/oauth';
import type { YouTubeChannel } from '@/types';

/** Resolve the connected channel for every dashboard page, not just /youtube. */
export async function getConnectedYouTubeChannel(): Promise<YouTubeChannel | null> {
  if (!isYouTubeConnected()) return null;
  const token = loadToken();
  if (!token) return youtubeApi.getChannel();

  const channel = await fetchMyChannel(token.accessToken);
  return {
    channelId: channel.channelId,
    channelName: channel.channelName,
    channelHandle: channel.channelHandle,
    thumbnail: channel.thumbnail,
    subscriberCount: channel.subscriberCount,
    connectedAt: new Date().toISOString(),
    tokenExpiry: new Date(token.expiresAt).toISOString(),
  };
}
