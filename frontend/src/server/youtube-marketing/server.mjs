// Adapted from youtube-marketing-skills e9136cb (MIT); see integrations/youtube-marketing-skills/LICENSE.
// Each MCP server instance gets one user's request-scoped auth. No local token files and no write tools.
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { google } from "googleapis";
import { isRelevantVideo } from "./relevance.mjs";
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
  if (!channelId) throw new Error('No authorized channel');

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
  history: { name: 'Uncover History', language: 'en', queries: ['hidden history', 'history documentary'], requiredTerms: ['history','historical','documentary','empire','war','ancient','civilization','dynasty','kingdom','revolution','medieval','century','battle','rome','roman','ww1','ww2','wwii'], excludedTerms: ['travel','tour','village','aliens','alien','ufo','ufos','paranormal','conspiracy'] },
  // Metadata can suggest history-explainer relevance, not verify the visual style.
  vault_verse: {
    name: '2D Illustrated Documentary', language: 'en',
    // Strict reference-only mode: no broad searches and no external competitor discovery.
    queries: [],
    evergreenQueries: [],
    // The user's three channels are the only fixed reference seeds. Other channels
    // must qualify against the same format/topic filters before entering the sample.
    seedChannels: [
      'UCKLr6NHQfx4KeBauxE21kUg', // Faultline History
      'UCYjRQ6T2BxBnJtPytI9OnNg', // History in Minutes
      'UCMQDlRCUK5Lh7kxp_fqFK3w', // Paper Billions
    ],
    seedChannelOverrides: {
      'UCKLr6NHQfx4KeBauxE21kUg': {
        requiredTerms: ['history','historical','empire','empires','nation','nations','country','countries','church','christianity','religion','rome','roman','crusades','vikings','kingdom','civilization','reformation','papacy'],
        excludedTerms: ['hindi','in hindi','urdu','countryball','countryballs','map animation','geography quiz','gaming','gameplay','reaction','shorts'],
      },
      'UCYjRQ6T2BxBnJtPytI9OnNg': {
        requiredTerms: ['entire history','history of','history in','conflict','country','countries','sparta','rome','islam','christianity','japan','india','ukraine','canada','empire','civilization','religion'],
        excludedTerms: ['hindi','in hindi','urdu','countryball','countryballs','map animation','geography quiz','gaming','gameplay','reaction','shorts'],
      },
      'UCMQDlRCUK5Lh7kxp_fqFK3w': {
        // This is a user-approved reference channel; its company titles do not always
        // contain generic finance words (e.g. "Why Oracle Just Crashed").
        requiredTerms: [],
        excludedTerms: ['cbse','ncert','upsc','ssc','ias','ips','neet','jee','pre-board','pre board','board exam','exam','syllabus','lecture','mcq','revision','tutorial','gameplay','countryball','countryballs','meme','memes','hindi','in hindi','urdu','in urdu','telugu','tamil'],
      },
    },
    requiredInTitle: true,
    // Broad union of the three reference-channel subjects. Per-channel overrides
    // keep each seed on its own subject lane; discovered channels must match this union.
    requiredTerms: [
      'history','historical','documentary','empire','empires','war','ancient','civilization','civilizations',
      'dynasty','dynasties','kingdom','kingdoms','revolution','medieval','century','battle','rome','roman',
      'japan','japanese','china','chinese','korea','korean','ottoman','byzantine','persia','persian',
      'religion','christianity','judaism','hinduism','islam','buddhism','crusades','colonial','vikings',
      'egypt','greece','india','russia','germany','france','spain','canada','africa','america','europe',
      'ww1','ww2','wwii','cold war','business','company','companies','money','finance','financial',
      'billion','billionaire','brand','corporate','startup','market','bank','economy','ipo','ceo',
      'stock','bitcoin','nvidia','ai bubble',
    ],
    excludedTerms: [
      'cbse','ncert','upsc','ssc','ias','ips','neet','jee','pre-board','pre board','board exam','exam',
      'syllabus','class 6','class 7','class 8','class 9','class 10','class 11','class 12',
      'grade 10','grade 11','grade 12','chapter 1','chapter 2','chapter 3','chapter 4','chapter 5',
      'chapter 6','chapter 7','chapter 8','chapter 9','chapter 10','lecture','mcq','mcqs','revision',
      'one shot','question paper','mock test','pen animation','telugu','in telugu','tamil','in tamil',
      'kannada','malayalam','bengali','marathi','gujarati','punjabi','odia','bhojpuri','haryanvi',
      'hindi','in hindi','urdu','in urdu','battle royale','who wins','love and hate','countryball',
      'countryballs','polandball','geo map','mapping','map animation','evolution of','meme','memes',
      'travel','village','tour','vlog','car','cars','traditions','aliens','alien','ufo','ufos',
      'paranormal','conspiracy',
    ],
  },
  // "full documentary" alone matched travel/village clickbait; anchor on history terms.
  entire_history: {
    name: 'Full History Documentaries',
    language: 'en',
    queries: ['complete history full documentary', 'the entire history full documentary', 'world war complete history documentary', 'ancient civilization full documentary'],
    duration: 'long',
    evergreenQueries: ['full history documentary', 'complete history documentary'],
    documentaryOnly: true,
    seedChannels: ['UCkjZpN55Sy9Z25y_aNhjjFA'],
    requiredTerms: ['documentary', 'complete history', 'full history', 'entire history', 'war', 'ancient', 'empire', 'civilization'],
    excludedTerms: ['travel', 'tour', 'village', 'map animation', 'countryball', 'gaming', 'gameplay', 'shorts', 'animated', 'animation', 'cartoon', 'minecraft', 'podcast', 'portrayed by', 'in 20 minutes', 'explained'],
  },
  // Roblox gameplay: evergreen "roblox but" finds the big all-time channels; recent searches show what is trending now.
  roblox: { name: 'Roblox Gaming', language: 'en', queries: ['roblox', 'roblox new game'], evergreenQueries: ['roblox but'],
    requiredTerms: ['roblox','obby','brainrot','bloxburg','brookhaven','blox fruits','adopt me','doors','bedwars','pls donate','grow a garden','99 nights','dress to impress','murder mystery','tower of hell','arsenal','jailbreak'],
    excludedTerms: ['robux generator','free robux','hack','exploit','script executor','condo'] },
  // Horror: the scary word must be in the TITLE. Before, village-craft clickbait ("5 sisters built a giant fish ship") got in.
  horror: { name: 'Horror Stories', language: 'en', queries: ['animated horror stories', '2d horror animation', 'scary stories animated', 'horror cartoon stories'], animatedHorrorOnly: true, requiredInTitle: true,
    requiredTerms: ['horror','horrors','horrifying','scary','scariest','creepy','creepiest','creepypasta','creepypastas','haunted','haunting','hauntings','ghost','ghosts','paranormal','terrifying','terror','nightmare','nightmares','demon','demons','demonic','possessed','possession','exorcism','cursed','curse','spooky','eerie','disturbing','sinister','monster','monsters','skinwalker','skinwalkers','wendigo','cryptid','cryptids','chilling','unexplained','supernatural','poltergeist','spirit','spirits','witch','witches','stalker','stalked','urban legend','urban legends','backrooms','analog horror','dark web','3am','3 am','graveyard','cemetery','evil','killer','scared','fear','bhoot','chudail','hunted','entity','entities'],
    excludedTerms: ['village girls','village girl','diy','recipe','cooking'] },
  horror_espanol: { name: 'Horror Español', language: 'es', queries: ['historias de terror animadas', 'historias de miedo animadas', 'animación de terror'], animatedHorrorOnly: true, requiredInTitle: true,
    requiredTerms: ['terror','terrorífico','terrorifica','terrorífica','terrorifico','miedo','horror','paranormal','fantasma','fantasmas','demonio','demonios','embrujada','embrujado','embrujo','leyenda','leyendas','aterrador','aterradora','escalofriante','escalofriantes','maldito','maldita','malditos','creepypasta','creepypastas','susto','sustos','espeluznante','espeluznantes','bruja','brujas','brujería','brujeria','espíritu','espiritu','espíritus','poseído','poseida','poseída','exorcismo','aparición','aparicion','apariciones','siniestro','siniestra','pesadilla','pesadillas','diablo','duende','duendes','nahual','llorona','sobrenatural','perturbador','perturbadora','tenebroso','tenebrosa','ouija','cementerio','panteón','panteon','criatura','criaturas','skinwalker'],
    excludedTerms: ['receta','cocina','diy'] },
  // Kids' dancing-alien videos (pose stills swapped on the beat). Evergreen search finds the big all-time channels.
  alien_dance: { name: 'Alien Dance (Kids)', language: 'en', queries: ['alien dance', 'dancing aliens'], evergreenQueries: ['alien dance song for kids'],
    requiredTerms: ['alien','aliens','dame tu cosita'],
    excludedTerms: ['ufo sighting','abduction','conspiracy','area 51','documentary','horror','scary','real footage','tutorial','how to make'] },
  war_stories: { name: 'War Stories', language: 'en', queries: ['war stories', 'battlefield stories'] },
});
// Explicit medium-duration requests retain the illustrated history-explainer lane.
const MEDIUM_HISTORY = {
    name: 'Full History Documentaries',
    language: 'en',
    queries: [
      'the entire history in 20 minutes',
      'history in 20 minutes explained',
      'history of empires documentary',
      'full history explained documentary',
    ],
    evergreenQueries: ['the entire history of', 'history in 20 minutes documentary'],
    seedChannels: [
      'UCKLr6NHQfx4KeBauxE21kUg', // Faultline History
      'UCYjRQ6T2BxBnJtPytI9OnNg', // History in Minutes
    ],
    seedChannelOverrides: {
      'UCKLr6NHQfx4KeBauxE21kUg': {
        requiredTerms: ['history','historical','empire','empires','nation','nations','country','countries','church','christianity','religion','rome','roman','crusades','vikings','kingdom','civilization','reformation','papacy'],
        excludedTerms: ['hindi','in hindi','urdu','countryball','countryballs','map animation','geography quiz','gaming','gameplay','reaction','shorts'],
      },
      'UCYjRQ6T2BxBnJtPytI9OnNg': {
        requiredTerms: ['entire history','history of','history in','conflict','country','countries','sparta','rome','islam','christianity','japan','india','ukraine','canada','empire','civilization','religion'],
        excludedTerms: ['hindi','in hindi','urdu','countryball','countryballs','map animation','geography quiz','gaming','gameplay','reaction','shorts'],
      },
    },
    requiredInTitle: true,
    requiredTerms: ['history','historical','documentary','empire','war','ancient','civilization','dynasty','kingdom','revolution','medieval','century','battle','rome','roman','ww1','ww2','wwii'],
    excludedTerms: [
      'travel','tour','tourism','car','cars','since 19','since 20','village','traditions','vlog','aliens','alien','ufo','ufos','paranormal','conspiracy',
      'map animation','animated map','countryball','countryballs','polandball','flag animation','geo map','mapping','evolution of',
      'moral story','moral stories','poor to rich','animal story','animal stories','kids story','kids stories','3d animated','3d animation',
    ],
    duration: 'long',
  };

async function researchNiche(auth, niche) {
  if (niche === 'vault_verse') return (await researchCompetitorChannels(auth, niche, 30, undefined, 'any')).research;
  const config = NICHES[niche];
  if (!config) throw new Error('Invalid niche');
  const youtube = google.youtube({version: 'v3', auth});
  const searches = await Promise.all(config.queries.map(q => youtube.search.list({part: ['snippet'], q, type: ['video'], maxResults: 50, order: 'relevance', safeSearch: 'strict', relevanceLanguage: config.language, ...(config.duration ? {videoDuration: config.duration} : {})})));
  for (const channelId of (config.seedChannels ?? []).filter(id => /^UC[\w-]{22}$/.test(id))) {
    searches.push(await youtube.search.list({part: ['snippet'], channelId, type: ['video'], maxResults: 15, order: 'viewCount', ...(config.duration ? { videoDuration: config.duration } : {})}));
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
  const stop = new Set(['the','and','for','with','from','this','that','you','your','are','was','how','why','what','video','stories','historia','historias','los','las','del','para','con','una']);
  const counts = new Map(); let total = 0;
  for (const v of videos) for (const word of v.title.toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu) || []) if (word.length >= 3 && !stop.has(word)) { counts.set(word, (counts.get(word) || 0) + 1); total++; }
  const keywords = [...counts].sort((a,b) => b[1]-a[1]).slice(0,20).map(([keyword,count]) => ({keyword,count,percentage: Math.round(count*100/total)}));
  const avg = key => Math.round(videos.reduce((sum,v) => sum + (Number.isFinite(v[key]) ? Math.max(0,v[key]) : 0), 0) / videos.length);
  return {niche: config.name, language: config.language, videoCount: videos.length, averageViews: avg('viewCount'), averageLikes: avg('likeCount'), averageComments: avg('commentCount'), keywords, titlePatterns: [], competitors: [], videos, generatedAt: new Date().toISOString()};
}

// Public YouTube Data API only. Results are a bounded, biased search sample,
// never private channel analytics or views accumulated within the period.
/** Smallest of the allowed windows (>= requested) holding at least `min` uploads. */
export function widenWindow(publishedDates, days, before, min = 12) {
  const end = Date.parse(before);
  const count = d => publishedDates.filter(iso => { const t = Date.parse(iso || ''); return Number.isFinite(t) && t <= end && t >= end - d * 86400000; }).length;
  for (const d of [7, 14, 30, 90, 365]) if (d >= days && count(d) >= min) return d;
  return Math.max(days, 365);
}

const HISTORY_FORMAT_PATTERNS = [
  /\b(?:the )?entire history of\b/i,
  /\b(?:the )?(?:full|complete|untold) history of\b/i,
  /\bhistory (?:of|in) .{3,}\b(?:in|within) \d+\s+minutes?\b/i,
  /\bhistory in \d+\s+minutes?\b/i,
  /\bchurch history\b/i,
];
const BUSINESS_FORMAT_PATTERNS = [
  /\bwhy .{3,}\b(?:just )?(?:crashed|failed|collapsed|went bankrupt|lost|won|popped|popping|exploded|matters)\b/i,
  /\bhow .{3,}\b(?:went from|became|built|changed|started|grew|collapsed|failed|created)\b/i,
  /\bwhat happened to .{3,}\b/i,
  /\bthe rise and fall of .{3,}\b/i,
];

/** Count distinct uploads matching reference title formats, not keywords inside one title. */
export function countReferenceFormatHits(titles, niche) {
  const uniqueTitles = [...new Set((titles || []).map(title => String(title || '').trim()).filter(Boolean))];
  if (!['vault_verse', 'entire_history'].includes(niche)) return uniqueTitles.length;
  return uniqueTitles.filter(title => {
    const historyMatch = HISTORY_FORMAT_PATTERNS.some(pattern => pattern.test(title));
    if (niche === 'entire_history') return historyMatch || /\b(?:full|complete|historical|history) documentary\b/i.test(title);
    return historyMatch || BUSINESS_FORMAT_PATTERNS.some(pattern => pattern.test(title));
  }).length;
}

export async function fetchPublicTranscript(videoId, requestFetch = fetch) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) return null;
  try {
    const watch = await requestFetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}&hl=en`, {
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; NurAuto/1.0)', 'accept-language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(9000),
      redirect: 'error',
    });
    if (!watch.ok) return null;
    const html = await watch.text();
    const trackMatch = /"captionTracks":\s*(\[[\s\S]*?\])/.exec(html)?.[1]
      ?? /"playerCaptionsTracklistRenderer":\{"captionTracks":(\[[\s\S]*?\])/.exec(html)?.[1];
    if (!trackMatch) return null;
    const tracks = JSON.parse(trackMatch.replace(/\\u0026/g, '&').replace(/\\"/g, '"'));
    if (!Array.isArray(tracks) || !tracks.length) return null;
    const track = tracks.find(item => item.languageCode?.toLowerCase().startsWith('en') && item.kind !== 'asr')
      || tracks.find(item => item.languageCode?.toLowerCase().startsWith('en'))
      || tracks.find(item => item.kind !== 'asr')
      || tracks[0];
    if (!track?.baseUrl) return null;
    const captionUrl = new URL(String(track.baseUrl).replace(/\\u0026/g, '&'));
    if (captionUrl.protocol !== 'https:' || !/(^|\.)youtube\.com$/.test(captionUrl.hostname)) return null;
    captionUrl.searchParams.set('fmt', 'json3');
    const captions = await requestFetch(captionUrl, { signal: AbortSignal.timeout(9000), redirect: 'error' });
    if (!captions.ok) return null;
    const payload = await captions.json();
    const events = Array.isArray(payload?.events) ? payload.events : [];
    const lines = events.flatMap(event => {
      const text = (event.segs || []).map(segment => segment.utf8 || '').join('').replace(/\s+/g, ' ').trim();
      if (!text) return [];
      const seconds = Math.max(0, Number(event.tStartMs || 0) / 1000);
      const stamp = `${String(Math.floor(seconds / 60)).padStart(2,'0')}:${String(Math.floor(seconds % 60)).padStart(2,'0')}`;
      return [`[${stamp}] ${text}`];
    });
    const text = lines.join(' ').slice(0, 9000);
    if (text.length < 80) return null;
    return { videoId, language: String(track.languageCode || 'unknown'), text, source: 'youtube-captions' };
  } catch {
    return null;
  }
}

async function researchCompetitorChannels(auth, niche, days, onProgress, duration = 'any') {
  const config = niche === 'entire_history' && duration === 'medium' ? MEDIUM_HISTORY : NICHES[niche];
  if (niche === 'entire_history' && duration === 'any') duration = 'long';
  if (!config || ![7, 14, 30, 90, 365].includes(days) || !['any','medium','long'].includes(duration)) throw new Error('Invalid research arguments');
  const youtube = google.youtube({ version: 'v3', auth });
  const referenceOnly = niche === 'vault_verse';
  const now = new Date();
  const after = new Date(now.getTime() - days * 86400000).toISOString();
  const before = now.toISOString();
  // Keep fallback Google Data API usage bounded: 4 recent + 2 evergreen searches.
  // Search hits are date-checked again below before they enter the final sample.
  const recentQueries = referenceOnly ? [] : config.queries.slice(0, 4);
  const evergreenQueries = referenceOnly ? [] : (config.evergreenQueries || []).slice(0, 2);
  const search = (q, recent) => youtube.search.list({ part:['snippet'], q, type:['video'], videoDuration:duration, maxResults:50, order:'viewCount', safeSearch:'strict', relevanceLanguage:config.language, ...(recent ? {publishedAfter:after, publishedBefore:before} : {}) });
  const [evergreen, discoveries] = await Promise.all([
    Promise.all(evergreenQueries.map(q => search(q, false).catch(() => ({data:{items:[]}})))),
    Promise.all(recentQueries.map(q => search(q, true))),
  ]);
  const seed = results => { const out = []; for (const result of results) for (const item of result.data.items || []) {
    const channel = item.snippet?.channelId;
    // Only channels whose discovered video is on-topic seed the competitor list.
    if (typeof channel === 'string' && channel && !out.includes(channel) && isRelevantVideo(item.snippet, config)) out.push(channel);
  } return out; };
  // Build a candidate pool, then rank channels by how closely their discovered titles
  // resemble the three user-approved reference formats (not merely the word "animation").
  const seeded = config.seedChannels || [];
  const discovered = referenceOnly ? [] : [...new Set([...seed(evergreen), ...seed(discoveries)])].filter(id => !seeded.includes(id));
  const candidateVideos = [...evergreen, ...discoveries].flatMap(result => result.data.items || []);
  // Count separate videos that repeat the known history/business documentary formats.
  const titlesByChannel = new Map();
  for (const item of candidateVideos) {
    const channelId = item.snippet?.channelId;
    const title = String(item.snippet?.title || '').trim();
    if (!channelId || !title || !isRelevantVideo(item.snippet, config)) continue;
    const titles = titlesByChannel.get(channelId) || [];
    titles.push(title);
    titlesByChannel.set(channelId, titles);
  }
  const strictDocumentaryNiche = ['vault_verse', 'entire_history'].includes(niche);
  const scores = new Map();
  for (const id of discovered) scores.set(id, countReferenceFormatHits(titlesByChannel.get(id) || [], niche));
  // A new channel needs at least TWO separate matching uploads. One lucky title
  // cannot establish that the channel consistently follows the reference format.
  const rankedDiscovered = discovered
    .filter(id => (scores.get(id) || 0) >= (strictDocumentaryNiche ? 2 : 1))
    .sort((a,b) => (scores.get(b) || 0) - (scores.get(a) || 0));
  // Always retain the three reference channels; other channels must pass the format gate.
  const MAX_CHANNELS = 35;
  const channelIds = referenceOnly ? [...seeded] : [...seeded, ...rankedDiscovered].slice(0, MAX_CHANNELS);
  if (!channelIds.length) throw Object.assign(new Error('No channels found'), {code: config.animatedHorrorOnly ? 'HORROR_NO_MATCH' : 'NO_CHANNELS'});
  // Quota: 1 evergreen search + 4 recent niche searches (100 units each), up to 30 uploads lists, plus video statistics batches.
  // Wider discovery is intentional; the sample remains restricted to the exact selected date window.
  // Keep the exact user-selected window; additional seed channels and search queries
  // improve sample breadth without mixing in older uploads.
  let windowAfter = after, effectiveDays = days;
  const inWindow = iso => {
    const t = Date.parse(iso || '');
    return Number.isFinite(t) && t <= Date.parse(before) && t >= Date.parse(windowAfter);
  };
  const [channelDetails, ...uploads] = await Promise.all([
    youtube.channels.list({part:['snippet','statistics'],id:channelIds}),
    ...channelIds.map(async channelId => {
      const result = await youtube.playlistItems.list({ part:['snippet','contentDetails'], playlistId:`UU${channelId.slice(2)}`, maxResults:50 }).catch(() => ({data:{items:[]}}));
      const items = (result.data.items || []).flatMap(item => {
        const sn = item.snippet || {}, videoId = item.contentDetails?.videoId || sn.resourceId?.videoId;
        const publishedAt = item.contentDetails?.videoPublishedAt || sn.publishedAt;
        if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(videoId) || typeof sn.title !== 'string') return [];
        if (!referenceOnly && !isRelevantVideo(sn, config.seedChannelOverrides?.[channelId] ? { ...config, ...config.seedChannelOverrides[channelId] } : config)) return [];
        return [{videoId, title:sn.title.slice(0,300), channelId, channelTitle:String(sn.channelTitle || sn.videoOwnerChannelTitle || '').slice(0,200), publishedAt:String(publishedAt).slice(0,40), thumbnail:String(sn.thumbnails?.medium?.url || '').slice(0,500)}];
      });
      if (onProgress) await onProgress({channelId, videos:items.filter(v => inWindow(v.publishedAt)).slice(0,8), total:channelIds.length});
      return items;
    }),
  ]);
  // Respect the exact period selected by the user. Never widen 7/14/30 days
  // to an older window just to reach a target sample size.
  effectiveDays = days;
  windowAfter = after;
  const MAX_VIDEOS_PER_CHANNEL = referenceOnly ? 50 : 8;

  // Merge actual recent search hits with channel uploads. Previously search hits
  // discovered channels but were discarded, so sparse uploads feeds could leave
  // the visible sample at only a handful of videos.
  const discoveredUploadsByChannel = new Map();
  for (const item of candidateVideos) {
    const sn = item.snippet || {};
    const videoId = item.id?.videoId;
    const channelId = sn.channelId;
    if (typeof videoId !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(videoId) || !channelIds.includes(channelId) || !inWindow(sn.publishedAt)) continue;
    const channelConfig = config.seedChannelOverrides?.[channelId] ? { ...config, ...config.seedChannelOverrides[channelId] } : config;
    if (!isRelevantVideo(sn, channelConfig)) continue;
    const list = discoveredUploadsByChannel.get(channelId) || [];
    list.push({
      videoId,
      title: String(sn.title || '').slice(0,300),
      channelId,
      channelTitle: String(sn.channelTitle || '').slice(0,200),
      publishedAt: String(sn.publishedAt).slice(0,40),
      thumbnail: String(sn.thumbnails?.medium?.url || '').slice(0,500),
    });
    discoveredUploadsByChannel.set(channelId, list);
  }
  const inWindowUploads = uploads.map((list, index) => {
    const channelId = channelIds[index];
    const combined = new Map();
    for (const video of [...list, ...(discoveredUploadsByChannel.get(channelId) || [])]) {
      if (!inWindow(video.publishedAt) || combined.has(video.videoId)) continue;
      combined.set(video.videoId, video);
    }
    return [...combined.values()]
      .sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0,MAX_VIDEOS_PER_CHANNEL);
  });
  uploads.splice(0, uploads.length, ...inWindowUploads);
  const found = new Set(uploads.flat().map(v => v.videoId));
  const videoIds = [...found];
  if (!videoIds.length) throw Object.assign(new Error('No videos found'), {code: config.animatedHorrorOnly ? 'HORROR_NO_MATCH' : 'NO_VIDEOS'});
  const detailPages = await Promise.all(Array.from({length:Math.ceil(videoIds.length/50)},(_,i)=>youtube.videos.list({part:['snippet','statistics','contentDetails'], id:videoIds.slice(i*50,i*50+50)})));
  const seconds = d => { const m=/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(d || ''); return m ? Number(m[1]||0)*86400+Number(m[2]||0)*3600+Number(m[3]||0)*60+Number(m[4]||0) : 0; };
  const durationOk = d => duration === 'any' || (duration === 'medium' ? seconds(d) >= 240 && seconds(d) <= 1200 : seconds(d) > 1200);
  const videoMap = new Map();
  for (const v of detailPages.flatMap(page => page.data.items || [])) {
    const sn = v.snippet || {}, st = v.statistics || {};
    const channelConfig = config.seedChannelOverrides?.[sn.channelId] ? { ...config, ...config.seedChannelOverrides[sn.channelId] } : config;
    if (!v.id || !found.has(v.id) || !channelIds.includes(sn.channelId) || !sn.title || (!referenceOnly && !isRelevantVideo(sn, channelConfig)) || !st.viewCount || !Number.isFinite(Number(st.viewCount))) continue;
    if (!inWindow(sn.publishedAt) || !durationOk(v.contentDetails?.duration)) continue;
    videoMap.set(v.id, {videoId:v.id,title:sn.title,description:(sn.description || '').slice(0,300),publishedAt:sn.publishedAt,channelId:sn.channelId,channelTitle:sn.channelTitle || '',viewCount:Number(st.viewCount),likeCount:Number(st.likeCount || 0),commentCount:Number(st.commentCount || 0),duration:v.contentDetails?.duration || '',thumbnail:sn.thumbnails?.medium?.url || ''});
  }
  const channels = [];
  for (let i=0; i<channelIds.length; i++) {
    const id=channelIds[i];
    const list = uploads[i].map(x => videoMap.get(x.videoId)).filter(v => v && v.channelId === id);
    const unique = [...new Map(list.map(v => [v.videoId,v])).values()]
      .sort((a,b) => referenceOnly
        ? Date.parse(b.publishedAt) - Date.parse(a.publishedAt)
        : b.viewCount - a.viewCount)
      .slice(0, referenceOnly ? 50 : 8);
    if (!unique.length) continue;
    const channel = (channelDetails.data.items || []).find(x => x.id === id);
    channels.push({id, name:channel?.snippet?.title || unique[0].channelTitle, videoCount:unique.length, averageViews:Math.round(unique.reduce((sum,v)=>sum+v.viewCount,0)/unique.length), videos:unique});
  }
  if (!channels.length) throw Object.assign(new Error('No videos found'), {code: config.animatedHorrorOnly ? 'HORROR_NO_MATCH' : 'NO_VIDEOS'});
  const videos = channels.flatMap(c=>c.videos).sort((a,b)=>b.viewCount-a.viewCount);
  const avg = key => Math.round(videos.reduce((sum,v)=>sum+(Number.isFinite(v[key])?v[key]:0),0)/videos.length);
  const averageChannelViews = Math.round(channels.reduce((sum,c)=>sum+c.videos.reduce((n,v)=>n+v.viewCount,0)/c.videos.length,0)/channels.length);
  const transcriptTargets = referenceOnly
    ? channels.flatMap(channel => {
        const newest = [...channel.videos].sort((a,b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))[0];
        const best = [...channel.videos].sort((a,b) => b.viewCount - a.viewCount)[0];
        return [...new Map([newest, best].filter(Boolean).map(video => [video.videoId, video])).values()];
      }).slice(0, 6)
    : [];
  const videoTranscripts = (await Promise.all(transcriptTargets.map(async video => {
    const transcript = await fetchPublicTranscript(video.videoId);
    return transcript ? { ...transcript, title: video.title } : null;
  }))).filter(Boolean);
  const visualSamples = referenceOnly
    ? transcriptTargets.map(video => ({
        videoId: video.videoId,
        title: video.title,
        channelTitle: video.channelTitle,
        thumbnail: video.thumbnail,
      }))
    : [];
  const sampleAfter = referenceOnly
    ? videos.reduce((oldest, video) => !oldest || Date.parse(video.publishedAt) < Date.parse(oldest) ? video.publishedAt : oldest, '')
    : windowAfter;
  const samplingMode = referenceOnly ? 'reference-channels-latest' : 'date-window';
  const research = {
    niche:config.name, language:config.language, videoCount:videos.length,
    averageViews:avg('viewCount'), averageLikes:avg('likeCount'), averageComments:avg('commentCount'),
    keywords:[], titlePatterns:[],
    competitors:channels.map(c=>({channelId:c.id,channelName:c.name,latestVideos:c.videos,mostViewedVideos:c.videos,averageViews:c.averageViews,totalVideos:c.videoCount,uploadFrequency:'unknown'})),
    videos, videoTranscripts, visualSamples, generatedAt:before,
    sampling:{mode:samplingMode,days:effectiveDays,publishedAfter:sampleAfter,publishedBefore:before,channelCount:channels.length},
  };
  return {
    niche, days:effectiveDays, ...(effectiveDays !== days ? {requestedDays:days} : {}),
    duration,
    samplingMode, publishedAfter:sampleAfter, publishedBefore:before,
    channels, averageChannelViews, topVideos:videos.slice(0,20), research,
  };
}

// A fresh public search for the suggested topic, separate from the seed sample.
async function validateTopicVideos(auth, query, days, duration) {
  const youtube = google.youtube({version:'v3',auth});
  const before = new Date().toISOString();
  const after = new Date(Date.parse(before) - days * 86400000).toISOString();
  const search = await youtube.search.list({part:['snippet'],q:query,type:['video'],videoDuration:duration,maxResults:25,order:'viewCount',safeSearch:'strict',publishedAfter:after,publishedBefore:before});
  const ids = [...new Set((search.data.items || []).map(x=>x.id?.videoId).filter(id=>typeof id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(id)))].slice(0,25);
  if (!ids.length) return {query, publishedAfter:after, publishedBefore:before, videos:[]};
  const details = await youtube.videos.list({part:['snippet','statistics','contentDetails'],id:ids});
  const videos = (details.data.items || []).flatMap(v => {
    const sn=v.snippet || {}, st=v.statistics || {}, published=Date.parse(sn.publishedAt || '');
    if (!ids.includes(v.id) || !sn.title || !sn.channelId || !Number.isFinite(published) || published < Date.parse(after) || published > Date.parse(before) || !st.viewCount || !Number.isFinite(Number(st.viewCount))) return [];
    return [{videoId:v.id,title:sn.title,description:'',publishedAt:sn.publishedAt,channelId:sn.channelId,channelTitle:sn.channelTitle || '',viewCount:Number(st.viewCount),likeCount:Number(st.likeCount || 0),commentCount:Number(st.commentCount || 0),duration:v.contentDetails?.duration || '',thumbnail:sn.thumbnails?.medium?.url || ''}];
  }).sort((a,b)=>b.viewCount-a.viewCount);
  return {query,publishedAfter:after,publishedBefore:before,videos};
}

// Only the authenticated channel's video may be queried for private analytics.
async function getVideoRetention(auth, videoId) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) throw new Error('Invalid video');
  const yt = google.youtube({version:'v3',auth});
  const mine = await yt.channels.list({part:['id'],mine:true});
  const channelId = mine.data.items?.[0]?.id;
  if (!channelId) throw new Error('No authorized channel');
  const response = await yt.videos.list({part:['snippet','contentDetails'],id:[videoId]});
  const video = response.data.items?.find(v=>v.id === videoId && v.snippet?.channelId === channelId);
  if (!video) throw Object.assign(new Error('Video is not owned by the authenticated channel'), { code: 'VIDEO_NOT_OWNED' });
  const duration = video.contentDetails?.duration || '';
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(duration);
  const seconds = match ? Number(match[1] || 0)*86400 + Number(match[2] || 0)*3600 + Number(match[3] || 0)*60 + Number(match[4] || 0) : 0;
  const published = Date.parse(video.snippet?.publishedAt || '');
  if (!Number.isFinite(seconds) || seconds <= 0 || !Number.isFinite(published) || published > Date.now()) throw new Error('Video metadata unavailable');
  const analytics = google.youtubeAnalytics({version:'v2',auth});
  const startDate = new Date(published).toISOString().slice(0,10);
  const endDate = new Date().toISOString().slice(0,10);
  const report = await analytics.reports.query({ids:'channel==MINE',startDate,endDate,metrics:'audienceWatchRatio',dimensions:'elapsedVideoTimeRatio',filters:`video==${videoId}`});
  return {videoId,title:video.snippet?.title || '',durationSeconds:seconds,startDate,endDate,columnHeaders:report.data.columnHeaders || [],rows:report.data.rows || []};
}

export const READ_TOOLS = ["get_channel_overview", "get_all_videos", "get_analytics_over_time", "get_top_videos_analytics", "get_audience_demographics", "get_traffic_sources", "analyze_and_suggest_topics", "search_niche_videos", "research_competitor_channels", "validate_topic_videos", "get_video_retention"];
export function createYouTubeMarketingServer(auth) {
  const server = new Server({ name: "youtube-analytics", version: "2.3.0-nurauto" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: READ_TOOLS.map(name => ({ name, description: `YouTube marketing read tool: ${name}`, inputSchema: name === "get_video_retention" ? { type: "object", properties: { videoId: { type: "string", pattern: "^[A-Za-z0-9_-]{11}$" } }, required: ["videoId"], additionalProperties: false } : name === "validate_topic_videos" ? { type: "object", properties: { query: { type: "string", minLength: 2, maxLength: 120 }, days: { type: "integer", enum: [7,14,30,90,365] }, duration: { type: "string", enum: ["any","medium","long"] } }, required: ["query","days","duration"], additionalProperties: false } : name === "research_competitor_channels" ? { type: "object", properties: { niche: { type: "string", enum: Object.keys(NICHES) }, days: { type: "integer", enum: [7,14,30,90,365] }, duration: { type: "string", enum: ["any", "medium", "long"] } }, required: ["niche", "days"], additionalProperties: false } : name === "search_niche_videos" ? { type: "object", properties: { niche: { type: "string", enum: Object.keys(NICHES) } }, required: ["niche"], additionalProperties: false } : { type: "object", properties: {}, additionalProperties: false } })) }));
  server.setRequestHandler(CallToolRequestSchema, async ({params}, extra) => {
    const name = params.name;
    const args = params.arguments || {};
    const validArgs = name === "get_video_retention" ? Object.keys(args).length === 1 && typeof args.videoId === "string" && /^[A-Za-z0-9_-]{11}$/.test(args.videoId) : name === "validate_topic_videos" ? Object.keys(args).length === 3 && typeof args.query === "string" && args.query.trim().length >= 2 && args.query.length <= 120 && [7,14,30,90,365].includes(args.days) && ["any","medium","long"].includes(args.duration) : name === "research_competitor_channels" ? (Object.keys(args).length === 2 || Object.keys(args).length === 3 && Object.hasOwn(args, "duration")) && (args.duration === undefined || ["any","medium","long"].includes(args.duration)) && typeof args.niche === "string" && Object.hasOwn(NICHES, args.niche) && [7,14,30,90,365].includes(args.days) : name === "search_niche_videos" ? Object.keys(args).length === 1 && typeof args.niche === "string" && Object.hasOwn(NICHES, args.niche) : Object.keys(args).length === 0;
    if (!READ_TOOLS.includes(name) || !validArgs) return {isError: true, content: [{type: "text", text: "Tool not enabled or invalid arguments"}]};
    try {
      let result;
      switch(name) {
        case "get_video_retention": result = await getVideoRetention(auth, args.videoId); break;
        case "validate_topic_videos": result = await validateTopicVideos(auth, args.query.trim(), args.days, args.duration); break;
        case "research_competitor_channels": {
          let completed = 0;
          const token = params._meta?.progressToken;
          const onProgress = token === undefined ? undefined : async (update) => {
            completed++;
            await extra.sendNotification({ method: 'notifications/progress', params: { progressToken: token, progress: completed, total: update.total, message: JSON.stringify(update) } });
          };
          result = await researchCompetitorChannels(auth, args.niche, args.days, onProgress, args.duration ?? "any"); break;
        }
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
      const message = status === "HORROR_NO_MATCH" ? "Tanlangan davr va davomiylikda 2D animatsiyaga ishora qiluvchi qo‘rqinchli video topilmadi. Davrni uzaytiring yoki davomiylikni o‘zgartiring; sarlavhasida animatsiya belgisi bo‘lmagan mos videolar ham tushib qolishi mumkin." : status === "VIDEO_NOT_OWNED" ? "Bu video ulangan kanalga tegishli emas yoki uni o‘qib bo‘lmadi. O‘z kanalingizdagi video va to‘g‘ri hisobni tekshiring." : status === 401 ? "Google ruxsati tugagan. Kanalni qayta ulang." : status === 403 ? "Google ruxsat bermadi: YouTube API kvotasi, API yoqilgani va Google ruxsatlarini tekshiring." : "YouTube ma’lumotlarini olib bo‘lmadi. Keyinroq qayta urinib ko‘ring.";
      return {isError: true, content: [{type: "text", text: message}]};
    }
  });
  return server;
}
