import { findWikipediaSources, type WikipediaSnapshot } from './wikipedia-sources';
import { possiblyRelated } from './sourced-idea';

/** Optional search only. Title overlap filters candidates; it does not verify the event. */
export async function optionalScriptWikipedia(title: string, lookup: typeof findWikipediaSources = findWikipediaSources): Promise<WikipediaSnapshot | undefined> {
  try {
    const snapshot = await lookup(title);
    const articles = snapshot.articles.filter(article => possiblyRelated(title, article.title));
    return articles.length ? { ...snapshot, articles } : undefined;
  } catch { return undefined; }
}
