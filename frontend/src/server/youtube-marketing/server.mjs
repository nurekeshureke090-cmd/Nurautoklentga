// Adapted from youtube-marketing-skills e9136cb (MIT); see integrations/youtube-marketing-skills/LICENSE.
// Each MCP server instance gets one user's request-scoped auth. No local token files and no write tools.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { google } from "googleapis";
import { isRelevantVideo } from "./relevance.mjs";

export const NICHES = Object.freeze({
  history: { name: 'Uncover History', language: 'en', queries: ['hidden history', 'history documentary'], requiredTerms: ['history','historical','documentary','empire','war','ancient','civilization','dynasty','kingdom','revolution','medieval','century','battle','rome','roman','ww1','ww2','wwii'], excludedTerms: ['travel','tour','village','aliens','alien','ufo','ufos','paranormal','conspiracy'] },
  vault_verse: {
    name: '2D Illustrated Documentary',
    language: 'en',
    queries: [],
    evergreenQueries: [],
    seedChannels: [
      'UCKLr6NHQfx4KeBauxE21kUg', // Faultline History
      'UCYjRQ6T2BxBnJtPytI9OnNg', // History in Minutes
    ],
    requiredTerms: ['history','historical','documentary','empire','war','ancient','civilization','dynasty','kingdom','revolution','medieval','century','battle','rome','roman','japan','china','korea','ottoman','religion','christianity','islam','crusades','colonial','vikings','egypt','greece','india','russia','germany','france','spain','africa','america','europe','ww1','ww2','wwii'],
    excludedTerms: ['hindi','urdu','countryball','map animation','gaming','gameplay','reaction','shorts','travel','village','tour','vlog','aliens','ufo','paranormal','conspiracy'],
  },
  entire_history: {
    name: 'Full History Documentaries',
    language: 'en',
    queries: ['complete history full documentary', 'the entire history full documentary', 'world war complete history documentary', 'ancient civilization full documentary'],
    videoDuration: 'long',
    documentaryOnly: true,
    seedChannels: ['UCkjZpN55Sy9Z25y_aNhjjFA'],
    requiredTerms: ['documentary', 'complete history', 'full history', 'entire history', 'war', 'ancient', 'empire', 'civilization'],
    excludedTerms: ['travel', 'tour', 'village', 'map animation', 'countryball', 'gaming', 'gameplay', 'shorts', 'animated', 'animation', 'cartoon', 'minecraft', 'podcast', 'portrayed by', 'in 20 minutes', 'explained'],
  },
  roblox: { name: 'Roblox Gaming', language: 'en', queries: ['roblox', 'roblox new game'], evergreenQueries: ['roblox but'], requiredTerms: ['roblox','obby','brainrot','bloxburg','brookhaven','blox fruits','adopt me','doors','bedwars'], excludedTerms: ['robux generator','free robux','hack','exploit'] },
  horror: { name: 'Horror Stories', language: 'en', queries: ['animated horror stories', '2d horror animation', 'scary stories animated'], animatedHorrorOnly: true, requiredInTitle: true, requiredTerms: ['horror','scary','creepy','haunted','ghost','paranormal','demon','cursed','nightmare','monster'], excludedTerms: ['village','diy','recipe','cooking'] },
  horror_espanol: { name: 'Horror Español', language: 'es', queries: ['historias de terror animadas', 'historias de miedo animadas'], animatedHorrorOnly: true, requiredInTitle: true, requiredTerms: ['terror','miedo','horror','fantasma','demonio','embrujada','leyenda','susto'], excludedTerms: ['receta','cocina','diy'] },
  alien_dance: { name: 'Alien Dance (Kids)', language: 'en', queries: ['alien dance', 'dancing aliens'], evergreenQueries: ['alien dance song for kids'], requiredTerms: ['alien','aliens','dame tu cosita'], excludedTerms: ['ufo sighting','abduction','conspiracy','documentary','horror'] },
  war_stories: { name: 'War Stories', language: 'en', queries: ['war stories', 'battlefield stories'] },
});

async function researchNiche(auth, niche) {
  const config = NICHES[niche];
  if (!config) throw new Error('Invalid niche');
  const youtube = google.youtube({version: 'v3', auth});
  const searches = await Promise.all(config.queries.map(q => youtube.search.list({part: ['snippet'], q, type: ['video'], maxResults: 25, order: 'relevance', safeSearch: 'strict', relevanceLanguage: config.language, ...(config.videoDuration ? { videoDuration: config.videoDuration } : {})})));
  for (const channelId of (config.seedChannels ?? []).filter((id) => /^UC[\w-]{22}$/.test(id))) {
    searches.push(await youtube.search.list({part: ['snippet'], channelId, type: ['video'], maxResults: 15, order: 'viewCount', ...(config.videoDuration ? { videoDuration: config.videoDuration } : {})}));
  }
  const entries = new Map();
  for (const search of searches) for (const item of search.data.items || []) {
    const id = item.id?.videoId;
    if (id && item.snippet?.title && !entries.has(id) && isRelevantVideo(item.snippet, config)) entries.set(id, item.snippet);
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
  return {niche: config.name, language: config.language, videoCount: videos.length, videos, generatedAt: new Date().toISOString()};
}

export function createYouTubeMarketingServer(auth) {
  const server = new Server({ name: 'youtube-marketing', version: '1.0.0' }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    if (name === 'search_niche_videos') return { content: [{ type: 'text', text: JSON.stringify(await researchNiche(auth, args.niche)) }] };
    if (name === 'research_competitor_channels') {
      const result = await researchNiche(auth, args.niche);
      return { content: [{ type: 'text', text: JSON.stringify({ channels: [{ id: 'mixed', name: 'Mixed', videoCount: result.videos.length, averageViews: 0, videos: result.videos }], topVideos: result.videos.slice(0, 20), research: result }) }] };
    }
    return { content: [{ type: 'text', text: 'Tool not found' }], isError: true };
  });
  return server;
}

export const READ_TOOLS = ['search_niche_videos', 'research_competitor_channels', 'validate_topic_videos'];
