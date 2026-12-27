// ===== Backend API Types =====

// Auth
export interface User {
  id: number;
  email: string;
  name: string;
  avatar: string | null;
  googleId: string;
}

export interface AuthResponse {
  success: boolean;
  data: {
    accessToken: string;
  };
}

export interface TokenPayload {
  userId: number;
  email: string;
  googleId: string;
}

// YouTube
export interface YouTubeChannel {
  channelId: string;
  channelName: string;
  channelHandle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
  connectedAt: string;
  tokenExpiry: string | null;
}

export interface YouTubeStats {
  subscriberCount: number;
  viewCount: number;
  videoCount: number;
}

export interface YouTubeVideo {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  duration: string;
}

// Kanal tahlili (AI) — yo'nalish tavsiyasi
export interface ChannelTopicSuggestion {
  topic: string;
  reason: string;
  confidence: number;
  suggestedTitle: string;
  keywords: string[];
}

export interface ChannelAnalysisResult {
  summary: string;
  bestTopics: ChannelTopicSuggestion[];
  workingPatterns: string[];
  weakSpots: string[];
  recommendedDuration: string;
  audience: string;
  nextActions: string[];
}

export interface ChannelAnalysisResponse {
  channel: {
    channelName: string;
    subscriberCount: number;
    videoCount: number;
    averageViews: number;
  };
  analysis: ChannelAnalysisResult;
}

// Research
export interface Niche {
  id: string;
  name: string;
  language: string;
}

export interface KeywordStat {
  keyword: string;
  count: number;
  percentage: number;
}

export interface TitlePattern {
  pattern: string;
  count: number;
  examples: string[];
}

export interface CompetitorAnalysis {
  channelId: string;
  channelName: string;
  averageViews: number;
  totalVideos: number;
  uploadFrequency: string;
}

export interface ResearchResult {
  niche: string;
  /** No YouTube market research was performed; title supplied by the user. */
  manualTopic?: true;
  source?: 'channel';
  channelName?: string;
  channelId?: string;
  videoTranscripts?: Array<{ videoId: string; title: string; language: string | null; text: string }>;
  visualSamples?: Array<{ videoId: string; title: string; channelTitle: string; thumbnail: string }>;
  channelVideos?: Array<{ videoId: string; title: string; description: string; publishedAt: string; channelId: string; channelTitle: string; viewCount: number; likeCount: number; commentCount: number; duration: string; thumbnail: string }>;
  videos?: Array<{ videoId: string; title: string; description: string; publishedAt: string; channelId: string; channelTitle: string; viewCount: number; likeCount: number; commentCount: number; duration: string; thumbnail: string }>;
  language: string;
  videoCount: number;
  averageViews: number;
  averageLikes: number;
  averageComments: number;
  keywords: KeywordStat[];
  titlePatterns: TitlePattern[];
  competitors: CompetitorAnalysis[];
  generatedAt: string;
  vaultDirection?: { thesis: string; sources: string[]; evidence?: string };
  /** Fetched Wikipedia excerpts are context, not independently verified facts. */
  wikipedia?: import('@/lib/wikipedia-sources').WikipediaSnapshot;
  /** Reference video used to pick this idea's topic; not factual verification. */
  competitorIdea?: import('@/lib/documentary-idea').CompetitorIdeaReference;
  /** Source snapshot for the selected exact Wikinews headline. */
  wikinews?: import('@/lib/sourced-idea').WikinewsSnapshot;
  sampling?: { mode?: 'date-window' | 'reference-channels-latest'; days: number; publishedAfter: string; publishedBefore: string; channelCount: number };
  /** Free vidIQ-style metrics computed from public YouTube data. */
  insights?: NicheInsights;
}

export interface OutlierVideo {
  videoId: string;
  title: string;
  channelTitle: string;
  viewCount: number;
  /** Views divided by the channel's lifetime average views per video. */
  outlierScore: number;
  /** Average views per hour since upload. */
  viewsPerHour: number;
  /** (likes + comments) / views, 0..1. */
  engagementRate: number;
  publishedAt: string;
  thumbnail: string;
}

export interface KeywordIdea {
  keyword: string;
  /** Rank in YouTube search autocomplete (1 = most searched suggestion). */
  rank: number;
  /** How many sampled top videos already target it in the title (competition proxy). */
  competingVideos: number;
  /** 0..100: higher means searched and less covered. */
  opportunity: number;
}

export interface NicheInsights {
  outliers: OutlierVideo[];
  keywordIdeas: KeywordIdea[];
  medianViewsPerHour: number;
  medianEngagementRate: number;
}

// AI Analysis (trend-focused)
export interface AIAnalysis {
  marketSummary: string;
  successfulPatterns: string[];
  avoidPatterns: string[];
  contentGaps: string[];
  recommendedDirection: string;
  audienceProfile: string;
  confidence: number;
  trendingTopics?: string[];
  emergingPatterns?: string[];
  trendSummary?: string;
}

export interface AnalysisMetrics {
  responseTime: number;
  totalTokens: number;
  model: string;
}

export interface AIAnalysisResponse {
  analysis: AIAnalysis;
  metrics: AnalysisMetrics;
}

// Video Ideas
export interface VideoIdea {
  id: number;
  title: string;
  hook: string;
  summary: string;
  whyItWillWork: string;
  targetEmotion: string;
  viralScore: number;
  estimatedCTR: string;
  estimatedRetention: string;
  competition: 'Low' | 'Medium' | 'High';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  estimatedDuration: string;
  thumbnailConcept: string;
  thumbnailText: string;
  searchKeywords: string[];
  targetAudience: string;
  seriesPotential: number;
  contentGapUsed: string;
  risks: string[];
  nextPossibleVideos: string[];
  inspiredByVideos?: number[];
  /** Roblox niche only: the game to play and what to record, in order. */
  robloxGame?: string;
  recordingPlan?: string[];
  /** Baki Niche/Subniche framework (optional, backward-compatible). */
  direction?: string;
  niche?: string;
  subniche?: string;
  formatType?: string;
  topicLifecycle?: 'Hype' | 'Evergreen';
  monetizationRisk?: 'Low' | 'Medium' | 'High';
  riskNote?: string;
  validationChecklist?: string[];
  rpmEstimateNote?: string;
  crossNicheTwists?: string[];
}

export interface ScoredIdea extends VideoIdea {
  score: number;
  scoreBreakdown: {
    viralPotential: number;
    competitionGap: number;
    audienceFit: number;
    originality: number;
    executionFeasibility: number;
  };
}

export interface VideoIdeasResponse {
  ideas: VideoIdea[];
  topIdeas: ScoredIdea[];
}

// Script
export interface ScriptPart {
  part: number;
  timecode: string;
  /** Erkin matn: intro | story_1 | chapter_7 | conclusion ... */
  type: string;
  content: string;
  visual: string;
  /** Ovoz uchun aynan o'qiladigan narration matni */
  audio: string;
  tone: string;
  /** Taxminiy narration davomiyligi (sekund) */
  durationSeconds?: number;
}

export interface ScriptMetadata {
  totalDuration: string;
  wordCount: number;
  estimatedWordsPerMinute: number;
  tone: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  productionTips: string[];
}

export interface Script {
  title: string;
  hook: string;
  structure: ScriptPart[];
  metadata: ScriptMetadata;
  factCheck?: string[];
}

// Thumbnail
export interface ThumbnailColors {
  primary: string;
  secondary: string;
  accent: string;
  highlight: string;
}

export interface ThumbnailText {
  primary: string;
  secondary: string;
}

export interface Thumbnail {
  concept: string;
  prompt: string;
  imageUrl?: string;
  visualElements: {
    background: string;
    foreground: string;
    focus: string;
    hiddenDetails: string[];
  };
  colors: ThumbnailColors;
  textOverlay: ThumbnailText;
  composition: {
    rule: string;
    subjectPosition: string;
    textPosition: string;
    depthLayers: number;
  };
  mood: string;
  style: string;
}

// Audio (Free Multi-Engine TTS — voiceover module)
export type AudioLanguageCode = 'uz' | 'en' | 'ru' | 'es';

export interface AudioVoice {
  id: string;
  name: string;
  gender: 'Male' | 'Female';
  description: string;
}

export interface AudioLanguage {
  name: string;
  voices: AudioVoice[];
}

export type AudioLanguages = Record<AudioLanguageCode, AudioLanguage>;

/** Voice entry returned by the raw Edge TTS voice list endpoint */
export interface EdgeVoice {
  shortName: string;
  name: string;
  locale: string;
  gender: string;
  language: string;
}

/** Response of POST /audio/demo */
export interface DemoAudio {
  filePath: string;
  audioUrl: string;
  size: number;
  chunks: number;
  engine?: string;
}

/** One synthesised script part (response of POST /audio/generate) */
export interface VoiceoverPart {
  part: number;
  text: string;
  voice: string;
  language: string;
  audioPath: string;
  audioUrl?: string;
  /** Separately encoded TTS chunks, avoiding unreliable concatenated MP3 duration headers. */
  audioChunks?: string[];
  duration?: number;
  format: string;
  size: number;
  chunks?: number;
  /** Which TTS produced it (e.g. "gemini-3.8-flash-tts", "edge-neural"). */
  engine?: string;
}

export interface VoiceoverResponse {
  sceneProjectId?: string;
  parts: VoiceoverPart[];
  totalParts: number;
  totalSize: number;
  language: string;
  generatedAt: string;
}

/** Local (numeric) prosody controls — converted to Edge TTS hints on the wire */
export interface VoiceSettings {
  voice: string;
  language: AudioLanguageCode;
  rate: number;
  volume: number;
  pitch: number;
}

// Image (visual / storyboard module)

/** One generated still — a script part plus its enhanced prompt and data-URI image */
export interface ImagePart {
  part: number;
  timecode: string;
  type: string;
  content: string;
  visual: string;
  audio: string;
  tone: string;
  durationSeconds?: number;
  imagePrompt: string;
  /** Birinchi kadr (server yo'li: /storage/images/...) */
  imageUrl?: string;
  /** Shu qism uchun barcha kadrlar — video yig'ishda ishlatiladi */
  shots?: string[];
  shotPrompts?: string[];
  shotNarrations?: string[];
}

/** Response of POST /image/generate */
export interface ImageGenerationResponse {
  images: ImagePart[];
  totalImages: number;
  /** Only set for images generated from an unchanged scene plan. */
  sourceKind?: 'script' | 'scene' | 'custom';
  scriptSignature?: string;
  complete?: boolean;
  sceneProjectId?: string;
  scenePromptList?: string;
  sceneFrames?: Array<string | null>;
  /** Flow arrives in discovery order, which may differ from numbered prompt order. */
  orderVerified?: boolean;
  orderMethod?: 'ai' | 'manual';
  orderSlots?: Array<{ part: number; shot: number }>;
}

// Video (final assembly module — FFmpeg)

/** One segment request item — server-side paths for both media files */
export interface VideoPartInput {
  part: number;
  audioUrl: string;
  /** Birinchi kadr (orqaga moslik uchun) */
  imageUrl?: string;
  /** Shu qism uchun barcha kadrlar — audio ular orasida bo'laklanadi */
  imageUrls?: string[];
  /** Veo bilan yaratilgan video kliplar indekslari (imageUrls ichida) */
  videoIndices?: number[];
  duration?: number;
  text?: string;
}

/** Response of POST /video/generate */
export interface VideoGenerationResponse {
  scriptSignature?: string;
  videoPath: string;
  videoUrl: string;
  size: number;
  duration: number;
  parts: number;
  /** Jami kadrlar (segmentlar) soni */
  shots?: number;
  resolution: string;
  generatedAt: string;
}

// Upload (final step — publish to YouTube)
export type PrivacyStatus = 'public' | 'unlisted' | 'private';

export interface VideoUploadResponse {
  id: string;
  title: string;
  description: string;
  url: string;
  thumbnail: string;
  uploadDate: string;
  privacyStatus: string;
}

/** Entry of GET /video/list */
export interface StoredVideo {
  name: string;
  url: string;
  size: number;
  createdAt: string;
}

export type VideoResolution = '1920x1080' | '1280x720' | '1080x1920';

// API Response wrapper
export interface APIResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

// Pipeline state
export interface PipelineState {
  currentStep: number;
  research: ResearchResult | null;
  analysis: AIAnalysisResponse | null;
  ideas: VideoIdeasResponse | null;
  selectedIdea: VideoIdea | null;
  script: Script | null;
  thumbnail: Thumbnail | null;
}

export const PIPELINE_STEPS = [
  { id: 'youtube', label: 'YouTube Connect', icon: 'youtube' },
  { id: 'research', label: 'Research', icon: 'search' },
  { id: 'analysis', label: 'AI Analysis', icon: 'brain' },
  { id: 'ideas', label: 'Video Ideas', icon: 'lightbulb' },
  { id: 'script', label: 'Script', icon: 'scroll' },
  { id: 'thumbnail', label: 'Thumbnail', icon: 'image' },
] as const;

// ===== YouTube Insights (vidIQ uslubi) =====
export interface VideoInsight {
  id: string;
  title: string;
  description: string;
  thumbnail: string;
  publishedAt: string;
  durationSec: number;
  durationText: string;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  viewsPerDay: number;
  viewsToSubs: number | null;
  outlier: number;
  tags: string[];
  titleHooks: string[];
  flags: string[];
  url: string;
}

export interface ChannelInsight {
  channelId: string;
  channelName: string;
  handle: string | null;
  thumbnail: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  averageViews: number;
  medianViews: number;
  uploadsPerMonth: number;
  bestWeekday: string | null;
  bestHour: number | null;
  topTags: Array<{ tag: string; count: number }>;
  keywordIdeas: Array<{ keyword: string; demand: number; competition: number; score: number }>;
  health: { score: number; notes: string[] };
  videos: VideoInsight[];
  source: 'api-key' | 'oauth' | 'scrape';
}

export interface TranscriptLine {
  startSec: number;
  text: string;
}

export interface TranscriptResult {
  videoId: string;
  language: string | null;
  available: boolean;
  lines: TranscriptLine[];
  text: string;
  srt: string;
  source: 'captions' | 'unavailable';
}

// Transkript AI tahlili
export interface TranscriptAnalysis {
  summary: string;
  hook: { quote: string; type: string; verdict: string };
  structure: Array<{ atSec: number; label: string; note: string }>;
  patterns: string[];
  weakSpots: string[];
  reusablePhrases: string[];
  whyItWorked: string[];
  nextVideoIdea: { title: string; outline: string[] };
  stats: { words: number; minutes: number; wordsPerMinute: number; questions: number; numbers: number };
}

// Loyiha ustasi: AI yozgan to'liq ovoz matni
export interface WizardScript {
  title: string;
  hook: string;
  scriptText: string;
  outline: Array<{ label: string; summary: string; approxSeconds: number }>;
  visuals: string[];
  language: string;
  wordCount: number;
  estimatedMinutes: number;
  channelNotes: string[];
}

/** Nisha radari — qizib turgan mavzular */
export interface RadarVideo {
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  publishedAt: string;
  ageHours: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  viewsPerHour: number;
  subscriberCount: number;
  reachRatio: number;
  /** 0..100 — qancha yuqori bo'lsa, kirish shunchalik foydali */
  opportunity: number;
  url: string;
}

export interface RadarTopic {
  keyword: string;
  videos: RadarVideo[];
  score: number;
  smallChannelHits: number;
}

export interface RadarResult {
  seeds: string[];
  checkedVideos: number;
  topics: RadarTopic[];
  verdict: string | null;
  ideas: Array<{ keyword: string; title: string; angle: string }>;
}
