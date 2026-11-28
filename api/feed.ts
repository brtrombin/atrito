import type { ApiRequest, ApiResponse } from '../server/supabase.js';
import { adminClient } from '../server/supabase.js';
import { buildRssFeed, type FeedEdition } from '../server/feed.js';

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== 'GET') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET');
    return res.end();
  }
  try {
    const db = adminClient();
    const { data, error } = await db
      .from('editions')
      .select('issue_date,intro,edition_articles(summary,translated_title,original_title,articles(canonical_url,title,source_name,published_at,kind))')
      .eq('status', 'published')
      .eq('is_public', true)
      .order('issue_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    if (!data) {
      res.statusCode = 404;
      res.setHeader('cache-control', 'public, max-age=60');
      res.end('No published edition');
      return;
    }

    const host = req.headers.host;
    const forwardedProto = req.headers['x-forwarded-proto'];
    const protocol = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : 'https';
    const origin = host ? protocol + '://' + host : '';
    const xml = buildRssFeed(data as unknown as FeedEdition, origin);
    res.statusCode = 200;
    res.setHeader('content-type', 'application/rss+xml; charset=utf-8');
    res.setHeader('cache-control', 'public, max-age=300, stale-while-revalidate=600');
    res.setHeader('x-content-type-options', 'nosniff');
    res.end(xml);
  } catch {
    res.statusCode = 503;
    res.setHeader('cache-control', 'no-store');
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.end('Feed temporarily unavailable');
  }
}
