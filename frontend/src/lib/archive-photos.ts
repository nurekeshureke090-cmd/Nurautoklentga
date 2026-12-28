/** Matnda nomi aytilgan odamning jamoat mulki (PD/CC0) portretini Wikidata + Commons'dan topadi. */
export type ArchivePhoto = { src: string; name: string; source: string };

const SKIP = /^(The|A|An|In|On|At|By|But|And|When|After|Before|As|For|From|With|This|That|Then|Yet|So|His|Her|Their|Its)\s+/;

export function personNames(text: string): string[] {
  const found = text.match(/\b\p{Lu}[\p{Ll}'-]+(?:\s+(?:(?:of|von|de|van)\s+)?(?:\p{Lu}[\p{Ll}'-]+|[IVX]+\b))+/gu) ?? [];
  return [...new Set(found.map((n) => n.replace(SKIP, '')).filter((n) => n.includes(' ')))];
}

const json = async (fetcher: typeof fetch, base: string, params: Record<string, string>) => {
  const res = await fetcher(`${base}?${new URLSearchParams({ ...params, format: 'json', origin: '*' })}`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
};

export async function findPortrait(name: string, fetcher: typeof fetch = fetch): Promise<ArchivePhoto | null> {
  const wd = 'https://www.wikidata.org/w/api.php';
  const id = (await json(fetcher, wd, { action: 'wbsearchentities', search: name, language: 'en', limit: '1' })).search?.[0]?.id;
  if (!id) return null;
  const claims = (await json(fetcher, wd, { action: 'wbgetentities', ids: id, props: 'claims' })).entities?.[id]?.claims;
  // Q5 = odam. Joy yoki voqea nomi portret bo'lib chiqmasin.
  if (!claims?.P31?.some((c: any) => c.mainsnak?.datavalue?.value?.id === 'Q5')) return null;
  const file = claims.P18?.[0]?.mainsnak?.datavalue?.value;
  if (!file) return null;
  const pages = (await json(fetcher, 'https://commons.wikimedia.org/w/api.php', { action: 'query', titles: `File:${file}`, prop: 'imageinfo', iiprop: 'url|extmetadata', iiurlwidth: '900' })).query?.pages;
  const info = (Object.values(pages ?? {})[0] as any)?.imageinfo?.[0];
  if (!info?.thumburl || !/^(public domain|cc0|pd)/i.test(info.extmetadata?.LicenseShortName?.value ?? '')) return null;
  const image = await fetcher(info.thumburl, { signal: AbortSignal.timeout(8000) });
  if (!image.ok) return null;
  const bytes = new Uint8Array(await image.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 32768) binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { src: `data:${image.headers.get('content-type') || 'image/jpeg'};base64,${btoa(binary)}`, name, source: info.descriptionurl };
}

/** Har bir odamning birinchi tilga olingan kadriga portret biriktiradi. Xato bo'lsa kadr o'zgarmaydi. */
export async function addArchivePortraits<T extends { voiceText?: string | null }>(frames: T[], fetcher: typeof fetch = fetch, max = 12): Promise<Array<T & { archive?: ArchivePhoto }>> {
  const seen = new Set<string>();
  const out: Array<T & { archive?: ArchivePhoto }> = [];
  let added = 0;
  for (const frame of frames) {
    let archive: ArchivePhoto | null = null;
    for (const name of personNames(frame.voiceText ?? '')) {
      if (added >= max || seen.has(name)) continue;
      seen.add(name);
      archive = await findPortrait(name, fetcher).catch(() => null);
      if (archive) { added++; break; }
    }
    out.push(archive ? { ...frame, archive } : frame);
  }
  return out;
}
