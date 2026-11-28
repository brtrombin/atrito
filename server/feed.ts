export type FeedArticle = {
  canonical_url?: string | null;
  title?: string | null;
  source_name?: string | null;
  published_at?: string | null;
  kind?: string | null;
};

export type FeedEdition = {
  issue_date: string;
  intro: string;
  edition_articles?: Array<{
    summary?: string | null;
    translated_title?: string | null;
    original_title?: string | null;
    articles?: FeedArticle | FeedArticle[] | null;
  }> | null;
};

function xmlText(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeHttpUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function articleRecord(value: FeedArticle | FeedArticle[] | null | undefined): FeedArticle | null {
  return Array.isArray(value) ? value[0] ?? null : value ?? null;
}

export function buildRssFeed(edition: FeedEdition, origin: string): string {
  const base = safeHttpUrl(origin);
  if (!base) throw new Error('A valid public feed origin is required.');

  const items = (edition.edition_articles ?? [])
    .map(row => {
      const article = articleRecord(row.articles);
      return { row, article, url: safeHttpUrl(article?.canonical_url) };
    })
    .flatMap(({ row, article, url }) => {
      if (!url) return [];
      const title = row.translated_title || article?.title || 'Leitura da edição';
      const description = [row.summary, article?.source_name].filter(Boolean).join(' · ');
      const date = new Date(article?.published_at || edition.issue_date);
      const pubDate = Number.isNaN(date.getTime()) ? '' : '<pubDate>' + date.toUTCString() + '</pubDate>';
      return [[
        '<item>',
        '<title>' + xmlText(title) + '</title>',
        '<link>' + xmlText(url) + '</link>',
        '<guid isPermaLink="true">' + xmlText(url) + '</guid>',
        '<description>' + xmlText(description) + '</description>',
        pubDate,
        '</item>',
      ].join('')];
    })
    .join('');

  const channelUrl = new URL('/feed.xml', base).toString();
  const description = edition.intro || 'Edição matinal de notícias, cultura e ensaios.';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    '<title>Atrito — revista matinal</title>',
    '<link>' + xmlText(channelUrl) + '</link>',
    '<description>' + xmlText(description) + '</description>',
    '<language>pt-BR</language>',
    '<lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>',
    items,
    '</channel></rss>',
  ].join('');
}
