/** Public video fields used to compare a channel with the videos viewers click through to. Titles are ignored. */
export interface VideoSignals {
  id: string;
  categoryId: string;
  topicIds: string[];
  topicLabels: string[];
  tags: string[];
  description: string;
}

export interface DirectionMatch {
  aligned: boolean;
  score: number;
  /** Tags and topic names viewers open, missing from the channel. */
  missingTags: string[];
  directionTags: string[];
}

const STOP = new Set(['the', 'and', 'for', 'with', 'this', 'that', 'from', 'your', 'you', 'are', 'was', 'were', 'have', 'has', 'not', 'but', 'his', 'her', 'its', 'their', 'about', 'into', 'over', 'after', 'before', 'they', 'them', 'what', 'when', 'where', 'which', 'will', 'just', 'than', 'then', 'also', 'more', 'most', 'some', 'such', 'only', 'other', 'video', 'videos', 'channel', 'subscribe', 'like', 'comment', 'https', 'http', 'www', 'com']);

function words(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).filter((word) => !STOP.has(word));
}

function add(map: Map<string, number>, key: string, amount = 1) {
  const clean = key.toLowerCase().trim();
  if (clean.length < 3 || clean.length > 40) return;
  map.set(clean, (map.get(clean) ?? 0) + amount);
}

function bag(videos: VideoSignals[]) {
  const tags = new Map<string, number>();
  const topics = new Map<string, number>();
  const categories = new Map<string, number>();
  const described = new Map<string, number>();
  for (const video of videos) {
    if (video.categoryId) add(categories, video.categoryId);
    for (const topic of video.topicIds) add(topics, topic);
    for (const tag of video.tags) add(tags, tag);
    for (const label of video.topicLabels) add(tags, label);
    for (const word of words(video.description)) add(described, word);
  }
  return { tags, topics, categories, described };
}

function overlap(left: Map<string, number>, right: Map<string, number>): number {
  const keys = new Set([...left.keys(), ...right.keys()]);
  if (!keys.size) return 0;
  let shared = 0;
  let total = 0;
  for (const key of keys) {
    const a = left.get(key) ?? 0;
    const b = right.get(key) ?? 0;
    shared += Math.min(a, b);
    total += Math.max(a, b);
  }
  return total ? shared / total : 0;
}

export function compareDirection(own: VideoSignals[], trends: VideoSignals[]): DirectionMatch {
  const channel = bag(own);
  const audience = bag(trends);
  const tagScore = overlap(channel.tags, audience.tags);
  const topicScore = overlap(channel.topics, audience.topics);
  const categoryScore = overlap(channel.categories, audience.categories);
  const descriptionScore = overlap(channel.described, audience.described);
  const score = tagScore * 0.4 + topicScore * 0.3 + categoryScore * 0.15 + descriptionScore * 0.15;
  const aligned = own.length > 0 && trends.length > 0 && (score >= 0.22 || (categoryScore >= 0.45 && (tagScore >= 0.08 || topicScore >= 0.08)));
  const directionTags = [...audience.tags.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([tag]) => tag);
  const missingTags = directionTags.filter((tag) => !channel.tags.has(tag)).slice(0, 8);
  return { aligned, score, missingTags, directionTags };
}

/** Keep the current channel text and add only the missing audience tags. */
export function channelTextUpdate(current: { description: string; keywords: string }, missingTags: string[]): { description: string; keywords: string } | null {
  const tags = [...new Set(missingTags.map((tag) => tag.trim()).filter((tag) => tag.length > 2))].slice(0, 8);
  if (!tags.length) return null;
  const existingKeywords = current.keywords.trim();
  const quoted = tags.map((tag) => (tag.includes(' ') ? `"${tag}"` : tag));
  const keywords = [existingKeywords, ...quoted].filter(Boolean).join(' ').slice(0, 500);
  const description = current.description.trim();
  const already = tags.every((tag) => description.toLowerCase().includes(tag));
  const sentence = `Viewers are opening videos about ${tags.slice(0, 4).join(', ')}.`;
  const nextDescription = already || description.includes(sentence) ? description : [description, sentence].filter(Boolean).join('\n\n').slice(0, 5000);
  if (keywords === existingKeywords && nextDescription === description) return null;
  return { description: nextDescription, keywords };
}
