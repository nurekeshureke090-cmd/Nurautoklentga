// Adapted from youtube-marketing-skills e9136cb (MIT); see integrations/youtube-marketing-skills/LICENSE.
// Each MCP server instance gets one user's request-scoped auth. No local token files and no write tools.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { google } from "googleapis";
async function getChannelStats(auth) {
  const youtube = google.youtube({ version: "v3", auth });
  const res = await youtube.channels.list({
    part: ["snippet", "statistics", "brandingSettings"],
    mine: true,
  });
  const ch = res.data.items?.[0];
  if (!ch) return { error: "No channel found" };
  return {
    id: ch.id,
    title: ch.snippet.title,
    description: ch.snippet.description,
    country: ch.snippet.country,
    publishedAt: ch.snippet.publishedAt,
    customUrl: ch.snippet.customUrl,
    subscriberCount: ch.statistics.subscriberCount,
    viewCount: ch.statistics.viewCount,
    videoCount: ch.statistics.videoCount,
    hiddenSubscriberCount: ch.statistics.hiddenSubscriberCount,
  };
}

async function getVideos(auth, maxResults = 50, order = "date") {
  const youtube = google.youtube({ version: "v3", auth });
  const chRes = await youtube.channels.list({ part: ["id"], mine: true });
  const channelId = chRes.data.items?.[0]?.id;

  const res = await youtube.search.list({
    part: ["id", "snippet"],
    channelId,
    maxResults,
    order,
    type: ["video"],
  });

  const videoIds = res.data.items.map((i) => i.id.videoId).filter(Boolean);
  if (!videoIds.length) return [];

  const statsRes = await youtube.videos.list({
    part: ["snippet", "statistics", "contentDetails", "status"],
    id: videoIds,
  });

  return statsRes.data.items.map((v) => ({
    id: v.id,
    url: `https://www.youtube.com/watch?v=${v.id}`,
    title: v.snippet.title,
    description: v.snippet.description?.substring(0, 300),
    publishedAt: v.snippet.publishedAt,
    duration: v.contentDetails.duration,
    tags: v.snippet.tags || [],
    privacyStatus: v.status?.privacyStatus,
    viewCount: parseInt(v.statistics.viewCount || 0),
    likeCount: parseInt(v.statistics.likeCount || 0),
    commentCount: parseInt(v.statistics.commentCount || 0),
    thumbnail: v.snippet.thumbnails?.medium?.url,
  }));
}

async function getAnalytics(auth, startDate, endDate, metrics, dimensions) {
  const youtubeAnalytics = google.youtubeAnalytics({ version: "v2", auth });
  const res = await youtubeAnalytics.reports.query({
    ids: "channel==MINE",
    startDate: startDate || getDateDaysAgo(30),
    endDate: endDate || getDateDaysAgo(0),
    metrics: metrics || "views,estimatedMinutesWatched,averageViewDuration,subscribersGained,subscribersLost,likes,comments",
    dimensions: dimensions || "day",
    sort: dimensions === "video" ? "-views" : "day",
    maxResults: 50,
  });
  return {
    columnHeaders: res.data.columnHeaders,
    rows: res.data.rows || [],
  };
}

async function getTopVideos(auth, days = 28) {
  const youtubeAnalytics = google.youtubeAnalytics({ version: "v2", auth });
  const res = await youtubeAnalytics.reports.query({
    ids: "channel==MINE",
    startDate: getDateDaysAgo(days),
    endDate: getDateDaysAgo(0),
    metrics: "views,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,subscribersGained,likes,comments",
    dimensions: "video",
    sort: "-views",
    maxResults: 25,
  });
  return {
    period: `Last ${days} days`,
    columnHeaders: res.data.columnHeaders,
    rows: res.data.rows || [],
  };
}

async function getAudienceData(auth) {
  const youtubeAnalytics = google.youtubeAnalytics({ version: "v2", auth });
  const [geo, device, age] = await Promise.all([
    youtubeAnalytics.reports.query({
      ids: "channel==MINE",
      startDate: getDateDaysAgo(90),
      endDate: getDateDaysAgo(0),
      metrics: "views,estimatedMinutesWatched",
      dimensions: "country",
      sort: "-views",
      maxResults: 10,
    }),
    youtubeAnalytics.reports.query({
      ids: "channel==MINE",
      startDate: getDateDaysAgo(90),
      endDate: getDateDaysAgo(0),
      metrics: "views,estimatedMinutesWatched",
      dimensions: "deviceType",
      sort: "-views",
    }),
    youtubeAnalytics.reports.query({
      ids: "channel==MINE",
      startDate: getDateDaysAgo(90),
      endDate: getDateDaysAgo(0),
      metrics: "viewerPercentage",
      dimensions: "ageGroup,gender",
    }),
  ]);

  return {
    topCountries: { headers: geo.data.columnHeaders, rows: geo.data.rows || [] },
    deviceTypes: { headers: device.data.columnHeaders, rows: device.data.rows || [] },
    ageDemographics: { headers: age.data.columnHeaders, rows: age.data.rows || [] },
  };
}

async function getTrafficSources(auth, days = 30) {
  const youtubeAnalytics = google.youtubeAnalytics({ version: "v2", auth });
  const res = await youtubeAnalytics.reports.query({
    ids: "channel==MINE",
    startDate: getDateDaysAgo(days),
    endDate: getDateDaysAgo(0),
    metrics: "views,estimatedMinutesWatched",
    dimensions: "insightTrafficSourceType",
    sort: "-views",
  });
  return {
    period: `Last ${days} days`,
    columnHeaders: res.data.columnHeaders,
    rows: res.data.rows || [],
  };
}

function getDateDaysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split("T")[0];
}


// NurAuto extension: search the selected niche rather than the authenticated channel.
// Each search costs YouTube Data API quota; only actual public video metadata is used.
export const NICHES = Object.freeze({
  history: { name: 'Uncover History', language: 'en', queries: ['hidden history', 'history documentary'] },
  horror: { name: 'Horror Stories', language: 'en', queries: ['horror stories', 'true horror stories'] },
  horror_espanol: { name: 'Horror Español', language: 'es', queries: ['historias de terror', 'historias de miedo'] },
  war_stories: { name: 'War Stories', language: 'en', queries: ['war stories', 'battlefield stories'] },
});
async function researchNiche(auth, niche) {
  const config = NICHES[niche];
  if (!config) throw new Error('Invalid niche');
  const youtube = google.youtube({version: 'v3', auth});
  const searches = await Promise.all(config.queries.map(q => youtube.search.list({part: ['snippet'], q, type: ['video'], maxResults: 25, order: 'relevance', relevanceLanguage: config.language})));
  const entries = new Map();
  for (const search of searches) for (const item of search.data.items || []) {
    const id = item.id?.videoId;
    if (id && item.snippet?.title && !entries.has(id)) entries.set(id, item.snippet);
  }
  const ids = [...entries.keys()].slice(0, 50);
  if (!ids.length) throw new Error('No videos found');
  const details = await youtube.videos.list({part: ['snippet', 'statistics', 'contentDetails'], id: ids});
  const videos = (details.data.items || []).filter(v => v.id && v.snippet?.title).map(v => ({
    videoId: v.id, title: v.snippet.title, description: (v.snippet.description || '').slice(0, 300),
    publishedAt: v.snippet.publishedAt || '', channelId: v.snippet.channelId || '', channelTitle: v.snippet.channelTitle || '',
    viewCount: Number(v.statistics?.viewCount || 0), likeCount: Number(v.statistics?.likeCount || 0), commentCount: Number(v.statistics?.commentCount || 0),
    duration: v.contentDetails?.duration || '', thumbnail: v.snippet.thumbnails?.medium?.url || '',
  }));
  if (!videos.length) throw new Error('No videos found');
  const stop = new Set(['the','and','for','with','from','this','that','you','your','are','was','how','why','what','video','stories','historia','historias','los','las','del','para','con','una']);
  const counts = new Map(); let total = 0;
  for (const v of videos) for (const word of v.title.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || []) if (word.length >= 3 && !stop.has(word)) { counts.set(word, (counts.get(word) || 0) + 1); total++; }
  const keywords = [...counts].sort((a,b) => b[1]-a[1]).slice(0,20).map(([keyword,count]) => ({keyword,count,percentage: Math.round(count*100/total)}));
  const avg = key => Math.round(videos.reduce((sum,v) => sum + (Number.isFinite(v[key]) ? Math.max(0,v[key]) : 0), 0) / videos.length);
  return {niche: config.name, language: config.language, videoCount: videos.length, averageViews: avg('viewCount'), averageLikes: avg('likeCount'), averageComments: avg('commentCount'), keywords, titlePatterns: [], competitors: [], videos, generatedAt: new Date().toISOString()};
}

export const READ_TOOLS = ["get_channel_overview", "get_all_videos", "get_analytics_over_time", "get_top_videos_analytics", "get_audience_demographics", "get_traffic_sources", "analyze_and_suggest_topics", "search_niche_videos"];
export function createYouTubeMarketingServer(auth) {
  const server = new Server({ name: "youtube-analytics", version: "2.3.0-nurauto" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: READ_TOOLS.map(name => ({ name, description: `YouTube marketing read tool: ${name}`, inputSchema: name === "search_niche_videos" ? { type: "object", properties: { niche: { type: "string", enum: Object.keys(NICHES) } }, required: ["niche"], additionalProperties: false } : { type: "object", properties: {}, additionalProperties: false } })) }));
  server.setRequestHandler(CallToolRequestSchema, async ({params}) => {
    const name = params.name;
    const args = params.arguments || {};
    const validArgs = name === "search_niche_videos" ? Object.keys(args).length === 1 && typeof args.niche === "string" && Object.hasOwn(NICHES, args.niche) : Object.keys(args).length === 0;
    if (!READ_TOOLS.includes(name) || !validArgs) return {isError: true, content: [{type: "text", text: "Tool not enabled or invalid arguments"}]};
    try {
      let result;
      switch(name) {
        case "search_niche_videos": result = await researchNiche(auth, args.niche); break;
        case "get_channel_overview": result = await getChannelStats(auth); break;
        case "get_all_videos": result = await getVideos(auth, 20, "date"); break;
        case "get_analytics_over_time": result = await getAnalytics(auth); break;
        case "get_top_videos_analytics": result = await getTopVideos(auth); break;
        case "get_audience_demographics": result = await getAudienceData(auth); break;
        case "get_traffic_sources": result = await getTrafficSources(auth); break;
        case "analyze_and_suggest_topics": {
          const [channel, videos, analytics] = await Promise.all([getChannelStats(auth), getVideos(auth, 50, "viewCount"), getTopVideos(auth, 90)]);
          result = {channel_summary: channel, top_videos_by_views: videos.slice(0, 10), analytics_top_performers: analytics, analysis_note: "Use this data with an AI to identify patterns and suggest topics."};
          break;
        }
      }
      return {content: [{type: "text", text: JSON.stringify(result)}]};
    } catch (error) {
      // Do not send OAuth tokens, raw Google errors or stack traces to the browser.
      const status = error?.response?.status || error?.code;
      const message = status === 401 ? "Google ruxsati tugagan. Kanalni qayta ulang." : status === 403 ? "Google ruxsat bermadi: Analytics API va kanal ruxsatlarini tekshiring." : "YouTube ma’lumotlarini olib bo‘lmadi. Keyinroq qayta urinib ko‘ring.";
      return {isError: true, content: [{type: "text", text: message}]};
    }
  });
  return server;
}
