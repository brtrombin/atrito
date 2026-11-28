export type FeedEdition = {
  issue_date: string;
  intro: string;
  edition_articles?: Array<{
    summary?: string | null;
    translated_title?: string | null;
    original_title?: string | null;
    articles?: {
      canonical_url?: string | null;
      title?: string | null;
      source_name?: string | null;
      published_at?: string | null;
      kind?: string | null;
    } | null;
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

export function buildRssFeed(edition: FeedEdition, origin: string): string {
  const base = safeHttpUrl(origin);
  if (!base) throw new Error('A valid public feed origin is required.');

  const items = (edition.edition_articles ?? [])
    .map(row => ({ row, url: safeHttpUrl(row.articles?.canonical_url) }))
    .filter((entry): entry is { row: NonNullable<FeedEdition['edition_articles']>[number]; url: string } => Boolean(entry.url))
    .map(({ row, url }) => {
      const article = row.articles;
      const title = row.translated_title || article?.title || 'Leitura da edição';
      const description = [row.summary, article?.source_name].filter(Boolean).join(' · ');
      const rawDate = article?.published_at || edition.issue_date;
      const date = new Date(rawDate);
      const pubDate = Number.isNaN(date.getTime()) ? '' : '<pubDate>' + date.toUTCString() + '</pubDate>';
      const guid = xmlText(url);
      return [
        '<item>',
        '<title>' + xmlText(title) + '</title>',
        '<link>' + xmlText(url) + '</link>',
        '<guid isPermaLink="true">' + guid + '</guid>',
        '<description>' + xmlText(description) + '</description>',
        pubDate,
        '</item>',
      ].join('');
    })
    .join('');

  const channelUrl = new URL('/feed.xml', base).toString();
  const title = 'Atrito — revista matinal';
  const description = edition.intro || 'Edição matinal de notícias, cultura e ensaios.';
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0"><channel>',
    '<title>' + xmlText(title) + '</title>',
    '<link>' + xmlText(channelUrl) + '</link>',
    '<description>' + xmlText(description) + '</description>',
    '<language>pt-BR</language>',
    '<lastBuildDate>' + new Date().toUTCString() + '</lastBuildDate>',
    items,
    '</channel></rss>',
  ].join('');
}
