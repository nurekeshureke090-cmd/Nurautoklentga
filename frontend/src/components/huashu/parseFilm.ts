/**
 * huashu-motion film HTML'ini tahlil qilish (studio uchun).
 * Faqat `data-composition-variables` va sarlavhani o'qiydi — HTML sanitizatsiya qilinmaydi,
 * chunki film iframe `sandbox` ichida ochiladi.
 */

export interface HuashuVariable {
  id: string;
  type: string;
  label: string;
  default: unknown;
  min?: number;
  max?: number;
  step?: number;
}

export function parseFilmHtml(html: string): { title: string; variables: HuashuVariable[] } {
  let variables: HuashuVariable[] = [];
  const m = html.match(/data-composition-variables='([\s\S]*?)'/);
  if (m) {
    try {
      const parsed = JSON.parse(m[1] ?? '[]'.replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
      if (Array.isArray(parsed)) variables = parsed.filter((v) => v && typeof v.id === 'string') as HuashuVariable[];
    } catch {
      variables = [];
    }
  }
  const titleMatch =
    html.match(/<title>([\s\S]*?)<\/title>/i) ??
    html.match(/data-composition-id="([^"]+)"/i);
  const title = (titleMatch?.[1] ?? 'film').replace(/\s+/g, ' ').trim();
  return { title, variables };
}
